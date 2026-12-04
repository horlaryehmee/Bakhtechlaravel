<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\OnlineStoreAnalytics;
use App\Services\OnlineStoreMailer;
use App\Support\OnlineStoreSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/**
 * Admin → Online store: switch the page on or off, review form records,
 * follow them up, and manage the automatic emails.
 */
class StoreLeadAdminController extends Controller
{
    public const STAGES = [
        'new' => 'New',
        'contacted' => 'Contacted',
        'deposit_paid' => 'Deposit paid',
        'building' => 'Building',
        'live' => 'Live',
        'lost' => 'Not interested',
    ];

    public function index(Request $request)
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:150'],
            'stage' => ['nullable', Rule::in(array_keys(self::STAGES))],
            'spam' => ['nullable', 'boolean'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        $query = DB::table('store_leads')
            ->when(! ($filters['spam'] ?? false), fn ($q) => $q->where('status', '!=', 'spam'))
            ->when($filters['spam'] ?? false, fn ($q) => $q->where('status', 'spam'))
            ->when($filters['stage'] ?? null, fn ($q, $stage) => $q->where('stage', $stage))
            ->when(trim((string) ($filters['search'] ?? '')) !== '', function ($q) use ($filters) {
                $like = '%'.addcslashes(trim($filters['search']), '%_\\').'%';
                $q->where(fn ($w) => $w->where('name', 'like', $like)->orWhere('business_name', 'like', $like)
                    ->orWhere('email', 'like', $like)->orWhere('phone', 'like', $like)->orWhere('reference', 'like', $like));
            })
            ->orderByDesc('id');

        $page = $query->paginate(20, ['id', 'reference', 'name', 'business_name', 'email', 'phone', 'business_type', 'ordering', 'timeline', 'score', 'stage', 'status', 'product_images', 'created_at']);
        $page->getCollection()->transform(fn ($l) => $this->listShape($l));

        $real = DB::table('store_leads')->where('status', '!=', 'spam');
        $summary = [
            'total' => (clone $real)->count(),
            'new' => (clone $real)->where('stage', 'new')->count(),
            'week' => (clone $real)->where('created_at', '>=', now()->subDays(7))->count(),
            'won' => (clone $real)->whereIn('stage', ['deposit_paid', 'building', 'live'])->count(),
            'spam' => DB::table('store_leads')->where('status', 'spam')->count(),
        ];
        $summary['won_value'] = $summary['won'] * (int) config('store_offer.price');

        return response()->json(['leads' => $page, 'summary' => $summary, 'stages' => self::STAGES, 'enabled' => OnlineStoreSettings::enabled()]);
    }

    public function show(int $id)
    {
        $lead = DB::table('store_leads')->find($id);
        abort_unless($lead, 404);
        $opt = StoreLeadController::OPTIONS;
        $label = fn (string $key) => $opt[$key][$lead->{$key} ?? ''] ?? null;

        return response()->json(['lead' => $this->listShape($lead) + [
            'answers' => array_values(array_filter([
                ['label' => 'Sells', 'value' => $label('business_type')],
                ['label' => 'Sells now on', 'value' => $label('current_channel')],
                ['label' => 'Customers should order', 'value' => $label('ordering')],
                ['label' => 'Products', 'value' => $label('product_count')],
                ['label' => 'Has a domain', 'value' => $label('has_domain')],
                ['label' => 'Wants to start', 'value' => $label('timeline')],
                ['label' => 'Prefers', 'value' => $label('contact_pref')],
            ], fn ($a) => $a['value'])),
            'message' => $lead->message,
            'notes' => $lead->notes,
            'source' => array_filter(['utm_source' => $lead->utm_source, 'utm_medium' => $lead->utm_medium, 'utm_campaign' => $lead->utm_campaign, 'referrer' => $lead->referrer]),
            'spam_reason' => $lead->spam_reason,
            'notified_at' => OnlineStoreAnalytics::iso($lead->notified_at),
            'client_notified_at' => OnlineStoreAnalytics::iso($lead->client_notified_at),
            'crm_contact_id' => DB::getSchemaBuilder()->hasTable('crm_contacts') ? DB::table('crm_contacts')->where('email', $lead->email)->value('id') : null,
        ]]);
    }

    public function update(Request $request, int $id)
    {
        abort_unless(DB::table('store_leads')->where('id', $id)->exists(), 404);
        $data = $request->validate([
            'stage' => ['sometimes', Rule::in(array_keys(self::STAGES))],
            'notes' => ['sometimes', 'nullable', 'string', 'max:10000'],
        ]);
        DB::table('store_leads')->where('id', $id)->update($data + ['updated_at' => now()]);

        // Keep the CRM deal in step with the lead's stage.
        if (isset($data['stage']) && DB::getSchemaBuilder()->hasTable('crm_deals')) {
            $dealStage = ['new' => 'new', 'contacted' => 'contacted', 'deposit_paid' => 'won', 'building' => 'won', 'live' => 'won', 'lost' => 'lost'][$data['stage']];
            DB::table('crm_deals')->where('source_type', 'store')->where('source_id', $id)->update(['stage' => $dealStage, 'updated_at' => now()]);
        }

        return $this->show($id);
    }

    public function destroy(int $id)
    {
        $lead = DB::table('store_leads')->find($id);
        abort_unless($lead, 404);
        Storage::disk('local')->deleteDirectory('store-leads/'.$lead->reference);
        DB::table('store_leads')->where('id', $id)->delete();

        return response()->json(['message' => 'Lead deleted.']);
    }

    public function image(int $id, int $index)
    {
        $lead = DB::table('store_leads')->find($id);
        abort_unless($lead, 404);
        $path = (json_decode((string) $lead->product_images, true) ?: [])[$index] ?? null;
        abort_unless($path && str_starts_with($path, 'store-leads/') && Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->response($path, null, ['Cache-Control' => 'private, max-age=3600']);
    }

    public function export(Request $request)
    {
        $opt = StoreLeadController::OPTIONS;
        $rows = DB::table('store_leads')->where('status', '!=', 'spam')->orderByDesc('id')->get();
        $safe = fn ($v) => preg_match('/^[=+\-@\t\r]/', (string) $v) ? "'".$v : (string) $v;

        return response()->streamDownload(function () use ($rows, $opt, $safe) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['Reference', 'Received', 'Stage', 'Score', 'Name', 'Business', 'Email', 'Phone', 'Sells', 'Sells now on', 'Customers order', 'Products', 'Has domain', 'Start', 'Prefers', 'Message', 'Photos', 'UTM source', 'UTM campaign', 'Notes']);
            foreach ($rows as $l) {
                fputcsv($out, array_map($safe, [
                    $l->reference, $l->created_at, self::STAGES[$l->stage] ?? $l->stage, $l->score, $l->name, $l->business_name, $l->email, $l->phone,
                    $opt['business_type'][$l->business_type] ?? '', $opt['current_channel'][$l->current_channel] ?? '', $opt['ordering'][$l->ordering] ?? '',
                    $opt['product_count'][$l->product_count] ?? '', $opt['has_domain'][$l->has_domain] ?? '', $opt['timeline'][$l->timeline] ?? '',
                    $opt['contact_pref'][$l->contact_pref] ?? '', $l->message, count(json_decode((string) $l->product_images, true) ?: []), $l->utm_source, $l->utm_campaign, $l->notes,
                ]));
            }
            fclose($out);
        }, 'online-store-leads-'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /** Funnel analytics: views, visitors, funnel steps, time on page, bounce rate, devices, states… */
    public function analytics(Request $request, OnlineStoreAnalytics $analytics)
    {
        $range = (string) $request->query('range', '7d');

        return response()->json($analytics->report($range));
    }

    /** Lightweight poll for the "on the page now" list. */
    public function active(OnlineStoreAnalytics $analytics)
    {
        $active = $analytics->active()->values();

        return response()->json(['count' => $active->count(), 'active' => $active]);
    }

    public function settings()
    {
        return response()->json([
            'settings' => OnlineStoreSettings::all(),
            'defaults' => OnlineStoreSettings::defaults(),
            'placeholders' => OnlineStoreSettings::PLACEHOLDERS,
            'fallback_recipients' => OnlineStoreSettings::adminRecipients(),
        ]);
    }

    public function updateSettings(Request $request)
    {
        $data = $request->validate([
            'enabled' => ['sometimes', 'boolean'],
            'admin_email_enabled' => ['sometimes', 'boolean'],
            'admin_recipients' => ['sometimes', 'nullable', 'string', 'max:1000', function ($attr, $value, $fail) {
                foreach (array_filter(preg_split('/[\s,;]+/', (string) $value)) as $email) {
                    if (! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                        $fail("\"{$email}\" is not a valid email address.");
                    }
                }
            }],
            'client_email_enabled' => ['sometimes', 'boolean'],
            'client_subject' => ['sometimes', 'required', 'string', 'max:190'],
            'client_message' => ['sometimes', 'required', 'string', 'max:10000'],
        ]);
        $data = array_map(fn ($v) => $v ?? '', $data);

        OnlineStoreSettings::save($data);

        return $this->settings();
    }

    /** Send a sample of either email to an address, using the latest lead (or sample data). */
    public function testEmail(Request $request)
    {
        $data = $request->validate([
            'type' => ['required', Rule::in(['admin', 'client'])],
            'to' => ['required', 'email', 'max:190'],
        ]);
        $lead = DB::table('store_leads')->where('status', '!=', 'spam')->latest('id')->first() ?? (object) [
            'id' => 0, 'reference' => 'OS-SAMPLE', 'name' => 'Sample Client', 'business_name' => 'Sample Store', 'email' => $data['to'],
            'phone' => '0801 234 5678', 'product_images' => '[]',
            'summary' => "Business: Sample Store\nSells: Fashion & clothing\nCustomers should order: Both\nWants to start: This week\nLead score: 95 (Hot)",
        ];
        $mailer = app(OnlineStoreMailer::class);
        $sent = $data['type'] === 'admin' ? $mailer->sendAdmin($lead, [$data['to']]) : $mailer->sendClient($lead, $data['to']);

        return $sent
            ? response()->json(['message' => 'Test email sent to '.$data['to'].'.'])
            : response()->json(['message' => 'The test email could not be sent. Check the mail settings.'], 422);
    }

    private function listShape(object $l): array
    {
        $opt = StoreLeadController::OPTIONS;

        return [
            'id' => $l->id,
            'reference' => $l->reference,
            'name' => $l->name,
            'business_name' => $l->business_name,
            'email' => $l->email,
            'phone' => $l->phone,
            'business_type' => $opt['business_type'][$l->business_type] ?? $l->business_type,
            'ordering' => $opt['ordering'][$l->ordering] ?? $l->ordering,
            'timeline' => $opt['timeline'][$l->timeline] ?? $l->timeline,
            'score' => (int) $l->score,
            'temperature' => StoreLeadController::temperature((int) $l->score),
            'stage' => $l->stage,
            'status' => $l->status,
            'images' => count(json_decode((string) ($l->product_images ?? '[]'), true) ?: []),
            'created_at' => OnlineStoreAnalytics::iso($l->created_at),
        ];
    }
}
