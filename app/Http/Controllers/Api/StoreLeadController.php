<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\CrmAutomationService;
use App\Services\OnlineStoreMailer;
use App\Support\OnlineStoreSettings;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/**
 * Leads from the /online-store page. Each lead is stored, added to the CRM
 * straight away (contact, activity and a deal for the package) and emailed
 * to the team.
 */
class StoreLeadController extends Controller
{
    public const OPTIONS = [
        'business_type' => [
            'fashion' => 'Fashion & clothing',
            'beauty' => 'Hair & beauty',
            'electronics' => 'Phones & gadgets',
            'food' => 'Food, cakes & gifts',
            'home' => 'Home & furniture',
            'digital' => 'Digital products',
            'general' => 'General store',
            'other' => 'Something else',
        ],
        'current_channel' => [
            'instagram' => 'Instagram / Facebook',
            'whatsapp' => 'WhatsApp',
            'physical' => 'Physical shop',
            'website' => 'Old website',
            'starting' => 'Just starting',
        ],
        'ordering' => [
            'both' => 'Both',
            'online' => 'Pay online on the website',
            'whatsapp' => 'Order through WhatsApp',
            'unsure' => 'Not sure yet',
        ],
        'product_count' => ['lt20' => 'Under 20', '20-100' => '20 to 100', '100+' => 'Over 100'],
        'has_domain' => ['no' => 'No, needs one', 'yes' => 'Yes, has one'],
        'timeline' => ['asap' => 'This week', 'month' => 'This month', 'later' => 'Later', 'browse' => 'Just asking'],
        'contact_pref' => ['whatsapp' => 'WhatsApp', 'call' => 'Phone call', 'email' => 'Email'],
    ];

    private const RECEIVED = 'Thanks. We have received your details.';

    public const MAX_IMAGES = 5;

    /** Whether the page is switched on (Admin → Online store). */
    public function status()
    {
        return response()->json(['enabled' => OnlineStoreSettings::enabled()]);
    }

    public function store(Request $request)
    {
        if (! OnlineStoreSettings::enabled()) {
            return response()->json(['message' => 'This page is not taking new requests right now. Please contact us on WhatsApp.'], 403);
        }

        $in = fn (string $key) => ['nullable', Rule::in(array_keys(self::OPTIONS[$key]))];
        $data = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:120'],
            'business_name' => ['nullable', 'string', 'max:120'],
            'email' => ['required', 'email:rfc', 'max:190'],
            'phone' => ['required', 'string', 'max:60', function ($attribute, $value, $fail) {
                if (strlen(preg_replace('/\D+/', '', (string) $value)) < 7) {
                    $fail('Please enter a valid WhatsApp or phone number.');
                }
            }],
            'business_type' => ['required', Rule::in(array_keys(self::OPTIONS['business_type']))],
            'current_channel' => ['required', Rule::in(array_keys(self::OPTIONS['current_channel']))],
            'ordering' => ['required', Rule::in(array_keys(self::OPTIONS['ordering']))],
            'timeline' => ['required', Rule::in(array_keys(self::OPTIONS['timeline']))],
            'product_count' => $in('product_count'),
            'has_domain' => $in('has_domain'),
            'contact_pref' => $in('contact_pref'),
            'message' => ['nullable', 'string', 'max:2000'],
            'utm_source' => ['nullable', 'string', 'max:100'],
            'utm_medium' => ['nullable', 'string', 'max:100'],
            'utm_campaign' => ['nullable', 'string', 'max:100'],
            'website' => ['nullable', 'string', 'max:120'],   // honeypot
            'submittedAt' => ['nullable', 'integer'],
            'product_images' => ['nullable', 'array', 'max:'.self::MAX_IMAGES],
            'product_images.*' => ['file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:6144'],
        ], [
            'product_images.max' => 'You can share up to '.self::MAX_IMAGES.' product photos.',
            'product_images.*.image' => 'Product photos must be JPG, PNG or WebP images.',
            'product_images.*.mimes' => 'Product photos must be JPG, PNG or WebP images.',
            'product_images.*.max' => 'Each product photo must be 6 MB or smaller.',
        ]);

        $data['phone'] = trim($data['phone']);
        $data['email'] = strtolower(trim($data['email']));
        $data['contact_pref'] ??= 'whatsapp';
        $ipHash = ($ip = trim((string) $request->ip())) !== '' ? hash('sha256', config('app.key').'|'.$ip) : null;

        $spam = $this->spamReason($data, $ipHash);
        $data['image_count'] = $spam ? 0 : count($request->file('product_images', []));
        $id = $this->insertLead($request, $data, $ipHash, $spam ? 'spam' : 'received', $spam);
        if (! $spam && $data['image_count']) {
            $this->storeImages($request, $id);
        }
        $lead = DB::table('store_leads')->find($id);

        if ($spam) {
            return response()->json(['message' => self::RECEIVED, 'reference' => $lead->reference]);
        }

        try {
            $this->addToCrm($lead);
        } catch (\Throwable $e) {
            report($e); // the lead is saved; the CRM page will pick it up on its next sync
        }

        app(OnlineStoreMailer::class)->sendAll($lead);

        return response()->json(['message' => self::RECEIVED, 'reference' => $lead->reference]);
    }

    /** Product photos are private: only admins can view them (Admin → Online store). */
    private function storeImages(Request $request, int $id): void
    {
        $reference = DB::table('store_leads')->where('id', $id)->value('reference');
        $paths = [];
        foreach ($request->file('product_images', []) as $file) {
            $ext = strtolower($file->guessExtension() ?: $file->getClientOriginalExtension() ?: 'jpg');
            $paths[] = $file->storeAs('store-leads/'.$reference, Str::random(24).'.'.$ext, 'local');
        }
        DB::table('store_leads')->where('id', $id)->update(['product_images' => json_encode(array_values(array_filter($paths))), 'updated_at' => now()]);
    }

    /** 0-100: how ready this lead is to buy. */
    public static function score(array $l): int
    {
        $s = 25;
        $s += ['asap' => 40, 'month' => 28, 'later' => 10, 'browse' => 0][$l['timeline'] ?? ''] ?? 0;
        $s += ['both' => 10, 'online' => 10, 'whatsapp' => 6, 'unsure' => 2][$l['ordering'] ?? ''] ?? 0;
        $s += ! empty($l['business_name']) ? 10 : 0;
        $s += ! empty($l['product_count']) ? 5 : 0;
        $s += ! empty($l['message']) ? 5 : 0;

        return max(0, min(100, $s));
    }

    public static function temperature(int $score): string
    {
        return $score >= 70 ? 'Hot' : ($score >= 40 ? 'Warm' : 'Cold');
    }

    private function spamReason(array $data, ?string $ipHash): ?string
    {
        if (! empty($data['website'])) {
            return 'honeypot';
        }
        $submittedAt = (int) ($data['submittedAt'] ?? 0);
        if ($submittedAt > 0 && now()->timestamp - $submittedAt < 4) {
            return 'submitted_too_fast';
        }
        if (preg_match_all('#https?://|www\.#i', (string) ($data['message'] ?? '')) > 2) {
            return 'too_many_links';
        }
        if ($ipHash && DB::table('store_leads')->where('ip_hash', $ipHash)->where('created_at', '>=', now()->subMinutes(10))->count() >= 3) {
            return 'too_many_recent_leads';
        }

        return null;
    }

    private function insertLead(Request $request, array $data, ?string $ipHash, string $status, ?string $spam): int
    {
        $label = fn (string $key) => self::OPTIONS[$key][$data[$key] ?? ''] ?? null;
        $score = self::score($data);
        $summary = collect([
            'Business' => $data['business_name'] ?? null,
            'Sells' => $label('business_type'),
            'Sells now on' => $label('current_channel'),
            'Customers should order' => $label('ordering'),
            'Products' => $label('product_count'),
            'Has a domain' => $label('has_domain'),
            'Wants to start' => $label('timeline'),
            'WhatsApp / phone' => $data['phone'],
            'Prefers' => $label('contact_pref'),
            'Product photos' => ! empty($data['image_count']) ? $data['image_count'].' uploaded' : null,
            'Lead score' => $score.' ('.self::temperature($score).')',
            'Message' => trim((string) ($data['message'] ?? '')) ?: null,
        ])->filter()->map(fn ($v, $k) => "{$k}: {$v}")->implode("\n");

        do {
            $reference = 'OS-'.strtoupper(Str::random(6));
        } while (DB::table('store_leads')->where('reference', $reference)->exists());

        return (int) DB::table('store_leads')->insertGetId([
            'reference' => $reference,
            'name' => trim($data['name']),
            'business_name' => trim((string) ($data['business_name'] ?? '')) ?: null,
            'email' => $data['email'],
            'phone' => $data['phone'],
            'business_type' => $data['business_type'],
            'current_channel' => $data['current_channel'],
            'ordering' => $data['ordering'],
            'product_count' => $data['product_count'] ?? null,
            'has_domain' => $data['has_domain'] ?? null,
            'timeline' => $data['timeline'],
            'contact_pref' => $data['contact_pref'],
            'message' => trim((string) ($data['message'] ?? '')) ?: null,
            'subject' => Str::limit(config('store_offer.name').' · '.$label('business_type').' · '.self::temperature($score), 190, ''),
            'summary' => $summary,
            'score' => $score,
            'status' => $status,
            'spam_reason' => $spam,
            'utm_source' => $data['utm_source'] ?? null,
            'utm_medium' => $data['utm_medium'] ?? null,
            'utm_campaign' => $data['utm_campaign'] ?? null,
            'referrer' => Str::limit((string) $request->headers->get('referer', ''), 1000, '') ?: null,
            'ip_hash' => $ipHash,
            'user_agent' => Str::limit((string) $request->userAgent(), 1000, '') ?: null,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    /**
     * Same records CrmController::syncSources() creates for source "store", made now
     * so automations (e.g. a welcome email) run immediately. Re-syncing is a no-op.
     */
    public static function addToCrm(object $lead): void
    {
        if (! DB::getSchemaBuilder()->hasTable('crm_contacts')) {
            return;
        }

        $contact = DB::table('crm_contacts')->where('email', $lead->email)->first();
        if (! $contact) {
            $contactId = DB::table('crm_contacts')->insertGetId([
                'email' => $lead->email, 'name' => $lead->name, 'phone' => $lead->phone,
                'company' => $lead->business_name, 'stage' => 'new', 'source' => 'store',
                'last_interaction_at' => $lead->created_at, 'created_at' => now(), 'updated_at' => now(),
            ]);
            app(CrmAutomationService::class)->run($contactId, 'contact_created');
        } else {
            $contactId = $contact->id;
            DB::table('crm_contacts')->where('id', $contactId)->whereNull('phone')->update(['phone' => $lead->phone]);
        }

        $companyId = null;
        if ($lead->business_name) {
            DB::table('crm_companies')->updateOrInsert(['name' => $lead->business_name], ['updated_at' => now()]);
            $companyId = DB::table('crm_companies')->where('name', $lead->business_name)->value('id');
            DB::table('crm_contacts')->where('id', $contactId)->whereNull('company_id')->update(['company_id' => $companyId]);
        }

        if (! DB::table('crm_deals')->where('source_type', 'store')->where('source_id', $lead->id)->exists()) {
            DB::table('crm_deals')->insert([
                'contact_id' => $contactId, 'company_id' => $companyId,
                'title' => Str::limit(config('store_offer.name').($lead->business_name ? ' – '.$lead->business_name : ''), 190, ''),
                'stage' => 'new', 'estimated_value' => config('store_offer.price'),
                'source_type' => 'store', 'source_id' => $lead->id,
                'created_at' => $lead->created_at, 'updated_at' => now(),
            ]);
        }

        if (! DB::table('crm_activities')->where('source_type', 'store')->where('source_id', $lead->id)->exists()) {
            DB::table('crm_activities')->insert([
                'contact_id' => $contactId, 'type' => 'store',
                'subject' => $lead->subject ?: 'Online store enquiry', 'body' => $lead->summary,
                'source_type' => 'store', 'source_id' => $lead->id,
                'created_at' => $lead->created_at, 'updated_at' => now(),
            ]);
            DB::table('crm_contacts')->where('id', $contactId)->where(function ($q) use ($lead) {
                $q->whereNull('last_interaction_at')->orWhere('last_interaction_at', '<', $lead->created_at);
            })->update(['last_interaction_at' => $lead->created_at]);
        }
    }
}
