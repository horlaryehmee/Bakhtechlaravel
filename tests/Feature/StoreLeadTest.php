<?php

namespace Tests\Feature;

use App\Support\AdminToken;
use App\Support\OnlineStoreSettings;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

class StoreLeadTest extends TestCase
{
    use RefreshDatabase;

    private function payload(array $overrides = []): array
    {
        return array_merge([
            'name' => 'Chioma Okafor',
            'business_name' => "Chi's Closet",
            'email' => 'Chioma@Example.test',
            'phone' => '0801 234 5678',
            'business_type' => 'fashion',
            'current_channel' => 'instagram',
            'ordering' => 'both',
            'product_count' => '20-100',
            'has_domain' => 'no',
            'timeline' => 'asap',
            'contact_pref' => 'whatsapp',
            'message' => 'I sell on Instagram.',
            'utm_source' => 'instagram',
            'submittedAt' => now()->subSeconds(30)->timestamp,
        ], $overrides);
    }

    public function test_lead_is_stored_added_to_crm_and_team_notified(): void
    {
        DB::table('settings')->updateOrInsert(['key' => 'contactEmail'], ['value' => 'admin@example.test', 'created_at' => now(), 'updated_at' => now()]);

        $response = $this->postJson('/api/store-leads', $this->payload());

        $response->assertOk()->assertJsonStructure(['message', 'reference']);
        $lead = DB::table('store_leads')->first();
        $this->assertSame('chioma@example.test', $lead->email);
        $this->assertSame('notified', $lead->status);
        $this->assertSame(95, (int) $lead->score);
        $this->assertStringContainsString('Sells: Fashion & clothing', $lead->summary);
        $this->assertSame('instagram', $lead->utm_source);

        $contact = DB::table('crm_contacts')->where('email', 'chioma@example.test')->first();
        $this->assertNotNull($contact);
        $this->assertSame('store', $contact->source);
        $this->assertDatabaseHas('crm_activities', ['contact_id' => $contact->id, 'source_type' => 'store', 'source_id' => $lead->id]);
        $this->assertDatabaseHas('crm_deals', ['contact_id' => $contact->id, 'source_type' => 'store', 'source_id' => $lead->id, 'estimated_value' => 135000]);
        $this->assertDatabaseHas('crm_companies', ['name' => "Chi's Closet"]);
    }

    public function test_crm_sync_does_not_duplicate_store_records(): void
    {
        $this->postJson('/api/store-leads', $this->payload())->assertOk();

        // The CRM's own source sync (run when admins open the CRM) must not add a second copy.
        $sync = new \ReflectionMethod(\App\Http\Controllers\Api\CrmController::class, 'syncSources');
        $sync->setAccessible(true);
        $sync->invoke(app(\App\Http\Controllers\Api\CrmController::class));

        $this->assertSame(1, DB::table('crm_contacts')->where('email', 'chioma@example.test')->count());
        $this->assertSame(1, DB::table('crm_activities')->where('source_type', 'store')->count());
        $this->assertSame(1, DB::table('crm_deals')->where('source_type', 'store')->count());
    }

    public function test_short_form_is_accepted_without_store_setup_questions(): void
    {
        $payload = [
            'name' => 'Chioma Okafor',
            'email' => 'chioma@example.test',
            'phone' => '0801 234 5678',
            'timeline' => 'month',
            'contact_pref' => 'whatsapp',
            'submittedAt' => now()->subSeconds(30)->timestamp,
        ];

        $this->postJson('/api/store-leads', $payload)->assertOk();

        $lead = DB::table('store_leads')->first();
        $this->assertNull($lead->business_type);
        $this->assertNull($lead->current_channel);
        $this->assertNull($lead->ordering);
        $this->assertSame('month', $lead->timeline);
        $this->assertSame('chioma@example.test', $lead->email);
    }

    public function test_honeypot_is_stored_as_spam_and_kept_out_of_crm(): void
    {
        $this->postJson('/api/store-leads', $this->payload(['website' => 'https://spam.example']))->assertOk();

        $this->assertDatabaseHas('store_leads', ['status' => 'spam', 'spam_reason' => 'honeypot']);
        $this->assertSame(0, DB::table('crm_contacts')->where('source', 'store')->count());
    }

    public function test_required_answers_are_validated(): void
    {
        $this->postJson('/api/store-leads', $this->payload(['email' => '', 'ordering' => 'teleport', 'phone' => '12']))
            ->assertStatus(422)
            ->assertJsonValidationErrors(['email', 'ordering', 'phone']);

        $this->assertSame(0, DB::table('store_leads')->count());
    }

    public function test_online_store_pages_are_served_with_metadata(): void
    {
        if (! is_file(public_path('index.html'))) {
            $this->markTestSkipped('Frontend build not present.');
        }

        $this->get('/online-store')->assertOk()->assertSee('Get Your Own Online Store for', false)->assertSee('index,follow', false);
        $this->get('/online-store/start')->assertOk()->assertSee('noindex, follow', false);
    }

    private function adminToken(string $role = 'admin'): string
    {
        config()->set('security.admin_token_secret', 'store-lead-test-secret');
        $id = DB::table('admins')->insertGetId(['email' => $role.'@example.test', 'password_hash' => bcrypt('password'), 'name' => 'Store test', 'role' => $role, 'created_at' => now(), 'updated_at' => now()]);

        return AdminToken::make(DB::table('admins')->where('id', $id)->first());
    }

    public function test_admin_and_client_both_get_an_email(): void
    {
        DB::table('settings')->updateOrInsert(['key' => 'contactEmail'], ['value' => 'admin@example.test', 'created_at' => now(), 'updated_at' => now()]);
        $sent = [];
        \Illuminate\Support\Facades\Event::listen(\Illuminate\Mail\Events\MessageSent::class, function ($e) use (&$sent) {
            $sent[] = ['to' => array_map(fn ($a) => $a->getAddress(), $e->message->getTo()), 'subject' => $e->message->getSubject(), 'text' => $e->message->getTextBody()];
        });

        $this->postJson('/api/store-leads', $this->payload())->assertOk();

        $this->assertCount(2, $sent);
        $this->assertSame(['admin@example.test'], $sent[0]['to']);
        $this->assertSame(['chioma@example.test'], $sent[1]['to']);
        $this->assertStringContainsString('We received your online store request (OS-', $sent[1]['subject']);
        $this->assertStringContainsString('Hi Chioma,', $sent[1]['text']);
        $this->assertStringContainsString('₦67,500', $sent[1]['text']);
        $this->assertNotNull(DB::table('store_leads')->value('client_notified_at'));
    }

    public function test_emails_can_be_switched_off_and_client_message_customised(): void
    {
        OnlineStoreSettings::save(['admin_email_enabled' => false, 'client_subject' => 'Hello {first_name}', 'client_message' => 'Thanks {name}, ref {reference}.']);
        $sent = [];
        \Illuminate\Support\Facades\Event::listen(\Illuminate\Mail\Events\MessageSent::class, function ($e) use (&$sent) { $sent[] = $e->message; });

        $this->postJson('/api/store-leads', $this->payload())->assertOk();

        $this->assertCount(1, $sent);
        $this->assertSame('Hello Chioma', $sent[0]->getSubject());
        $this->assertMatchesRegularExpression('/^Thanks Chioma Okafor, ref OS-\w{6}\.$/', $sent[0]->getTextBody());
    }

    public function test_product_photos_are_stored_privately_and_viewable_by_admins(): void
    {
        Storage::fake('local');
        $payload = $this->payload() + ['product_images' => [UploadedFile::fake()->image('dress.jpg', 400, 400), UploadedFile::fake()->image('shoe.png', 300, 300)]];

        $this->post('/api/store-leads', $payload, ['Accept' => 'application/json'])->assertOk();

        $lead = DB::table('store_leads')->first();
        $paths = json_decode($lead->product_images, true);
        $this->assertCount(2, $paths);
        Storage::disk('local')->assertExists($paths[0]);
        $this->assertStringContainsString('Product photos: 2 uploaded', $lead->summary);

        $this->get('/api/admin/online-store/leads/'.$lead->id.'/images/0')->assertUnauthorized();
        $this->withToken($this->adminToken())->get('/api/admin/online-store/leads/'.$lead->id.'/images/0')->assertOk();
    }

    public function test_more_than_five_photos_are_rejected(): void
    {
        $images = array_map(fn ($i) => UploadedFile::fake()->image("p{$i}.jpg"), range(1, 6));
        $this->post('/api/store-leads', $this->payload() + ['product_images' => $images], ['Accept' => 'application/json'])
            ->assertStatus(422)->assertJsonValidationErrors(['product_images']);
    }

    public function test_disabled_page_rejects_leads_and_returns_not_found(): void
    {
        OnlineStoreSettings::save(['enabled' => false]);

        $this->getJson('/api/store-leads/status')->assertOk()->assertJson(['enabled' => false]);
        $this->postJson('/api/store-leads', $this->payload())->assertForbidden();
        $this->assertSame(0, DB::table('store_leads')->count());
        $this->get('/online-store')->assertNotFound();
        $this->get('/online-store/start')->assertNotFound();
    }

    public function test_admin_can_list_update_export_delete_and_change_settings(): void
    {
        $this->postJson('/api/store-leads', $this->payload())->assertOk();
        $this->postJson('/api/store-leads', $this->payload(['email' => 'bot@example.test', 'website' => 'spam']))->assertOk();
        $id = DB::table('store_leads')->where('email', 'chioma@example.test')->value('id');

        $this->getJson('/api/admin/online-store/leads')->assertUnauthorized();
        $this->withToken($this->adminToken('viewer'))->getJson('/api/admin/online-store/leads')->assertForbidden();
        $token = $this->adminToken();

        $this->withToken($token)->getJson('/api/admin/online-store/leads')->assertOk()
            ->assertJsonPath('summary.total', 1)->assertJsonPath('summary.spam', 1)
            ->assertJsonPath('leads.data.0.email', 'chioma@example.test')->assertJsonPath('leads.data.0.temperature', 'Hot');
        $this->withToken($token)->getJson('/api/admin/online-store/leads?spam=1')->assertOk()->assertJsonPath('leads.data.0.email', 'bot@example.test');
        $this->withToken($token)->getJson('/api/admin/online-store/leads?search=Closet')->assertOk()->assertJsonPath('leads.total', 1);

        $this->withToken($token)->getJson('/api/admin/online-store/leads/'.$id)->assertOk()
            ->assertJsonPath('lead.answers.0.value', 'Fashion & clothing')->assertJsonPath('lead.source.utm_source', 'instagram');

        $this->withToken($token)->patchJson('/api/admin/online-store/leads/'.$id, ['stage' => 'deposit_paid', 'notes' => 'Paid by transfer'])->assertOk()
            ->assertJsonPath('lead.stage', 'deposit_paid')->assertJsonPath('lead.notes', 'Paid by transfer');
        $this->assertDatabaseHas('crm_deals', ['source_type' => 'store', 'source_id' => $id, 'stage' => 'won']);

        $csv = $this->withToken($token)->get('/api/admin/online-store/leads/export')->assertOk()->streamedContent();
        $this->assertStringContainsString('chioma@example.test', $csv);
        $this->assertStringNotContainsString('bot@example.test', $csv);

        $this->withToken($token)->putJson('/api/admin/online-store/settings', ['enabled' => false, 'admin_recipients' => 'a@example.test, b@example.test'])->assertOk()
            ->assertJsonPath('settings.enabled', false)->assertJsonPath('fallback_recipients', ['a@example.test', 'b@example.test']);
        $this->withToken($token)->putJson('/api/admin/online-store/settings', ['admin_recipients' => 'not-an-email'])->assertStatus(422);

        $this->withToken($token)->postJson('/api/admin/online-store/test-email', ['type' => 'client', 'to' => 'me@example.test'])->assertOk();

        $this->withToken($token)->deleteJson('/api/admin/online-store/leads/'.$id)->assertOk();
        $this->assertDatabaseMissing('store_leads', ['id' => $id]);
    }

    private function visit(string $session, string $path, int $seconds, array $extra = []): void
    {
        DB::table('visits')->insert(array_merge([
            'visitor_id' => 'v-'.$session, 'session_id' => $session, 'path' => $path, 'duration_seconds' => $seconds,
            'device_type' => 'mobile', 'browser' => 'Chrome', 'country' => 'Nigeria', 'region' => 'Lagos', 'city' => 'Lekki',
            'source' => 'Instagram', 'source_type' => 'social', 'created_at' => now()->subHour(), 'updated_at' => now()->subHour(),
            'last_seen_at' => now()->subHour(),
        ], $extra));
    }

    public function test_funnel_analytics_report(): void
    {
        $this->visit('bounce', '/online-store', 0);
        $this->visit('buyer', '/online-store?utm_source=instagram', 40);
        $this->visit('buyer', '/online-store/start', 60);
        $this->visit('buyer', '/online-store/thank-you', 15);
        $this->visit('dropoff', '/online-store', 30, ['device_type' => 'desktop', 'region' => 'FCT', 'city' => 'Abuja']);
        $this->visit('dropoff', '/online-store/start', 15, ['device_type' => 'desktop', 'region' => 'FCT', 'city' => 'Abuja', 'last_seen_at' => now()->subSeconds(20)]);
        $this->visit('robot', '/online-store', 0, ['device_type' => 'bot']);
        $this->visit('other', '/about', 50);
        $this->postJson('/api/store-leads', $this->payload())->assertOk();

        $r = $this->withToken($this->adminToken())->getJson('/api/admin/online-store/analytics?range=7d')->assertOk()->json();

        $this->assertSame(6, $r['summary']['page_views']);
        $this->assertSame(3, $r['summary']['sessions']);
        $this->assertSame(1, $r['summary']['leads']);
        $this->assertEquals(33.3, $r['summary']['bounce_rate']);         // 1 of 3 landing sessions
        $this->assertEquals(23, $r['summary']['avg_time_on_page']);      // (0 + 40 + 30) / 3
        $this->assertSame(1, $r['summary']['active_now']);               // seen 20 seconds ago
        $this->assertSame([3, 2, 1], array_column($r['funnel'], 'sessions'));
        $this->assertSame('Lagos, Nigeria', $r['states'][0]['name']);
        $this->assertSame(2, $r['states'][0]['count']);
        $this->assertSame('Mobile', $r['devices'][0]['name']);
        $this->assertSame('Opened the form', $r['active'][0]['step']);
        $this->assertSame('Lekki, Lagos, Nigeria', collect($r['recent'])->firstWhere('reached', 'thanks')['location']);

        $this->withToken($this->adminToken('viewer'))->getJson('/api/admin/online-store/analytics')->assertForbidden();
    }

    public function test_visits_record_the_state_from_location_headers(): void
    {
        $this->withHeaders(['CF-IPCountry' => 'NG', 'CF-IPCity' => 'Ikeja', 'CF-Region' => 'Lagos'])
            ->postJson('/api/visits', ['eventType' => 'pageview', 'path' => '/online-store', 'visitorId' => 'abc', 'sessionId' => 'sess-1'])
            ->assertNoContent();

        $this->assertDatabaseHas('visits', ['path' => '/online-store', 'country' => 'NG', 'region' => 'Lagos', 'city' => 'Ikeja']);
    }
}
