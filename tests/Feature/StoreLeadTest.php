<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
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
}
