<?php

use App\Http\Controllers\Api\BakhtechApiController;
use App\Http\Controllers\Api\BookingCmsController;
use App\Http\Controllers\Api\CrmController;
use App\Http\Controllers\Api\CrmDemoController;
use App\Http\Controllers\Api\CrmEmailProgramController;
use App\Http\Controllers\Api\CrmMarketingController;
use App\Http\Controllers\Api\CrmAutomationController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\MailSettingsController;
use App\Http\Controllers\Api\PricingController;
use App\Http\Controllers\Api\RedisSettingsController;
use App\Http\Controllers\Api\SiteIncidentController;
use App\Http\Controllers\Api\SystemMaintenanceController;
use App\Http\Middleware\RequireAdminToken;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\Facades\Schema;

require __DIR__.'/client-portal.php';
Route::post('/maintenance/notify', [\App\Http\Controllers\Api\MaintenanceNotificationController::class, 'store']);

Route::prefix('quote-builder')->group(function () {
    Route::get('/catalog', [\App\Http\Controllers\Api\QuoteBuilderController::class, 'catalog'])->middleware('throttle:public-read');
    Route::post('/estimate', [\App\Http\Controllers\Api\QuoteBuilderController::class, 'estimate'])->middleware('throttle:public-read');
    Route::post('/quotes', [\App\Http\Controllers\Api\QuoteBuilderController::class, 'store'])->middleware('throttle:quote-submission');
});
Route::prefix('admin/quote-builder')->middleware([RequireAdminToken::class, 'admin.role:admin', 'throttle:admin-read'])->group(function () {
    Route::get('/catalog', [\App\Http\Controllers\Api\QuoteBuilderController::class, 'admin']);
    Route::get('/quotes', [\App\Http\Controllers\Api\QuoteBuilderController::class, 'quotes']);
    Route::get('/quotes/{id}', [\App\Http\Controllers\Api\QuoteBuilderController::class, 'showQuote'])->whereNumber('id');
    Route::post('/order/{entity}', [\App\Http\Controllers\Api\QuoteBuilderController::class, 'reorder'])->middleware('throttle:admin-write');
    Route::post('/{entity}/{id?}', [\App\Http\Controllers\Api\QuoteBuilderController::class, 'save'])->whereNumber('id')->middleware('throttle:admin-write');
});

Route::get('/health', [HealthController::class, 'health']);
Route::get('/ready', [HealthController::class, 'ready']);
Route::get('/sitemap.xml', function () {
    $baseUrl = rtrim((string) config('app.url', 'https://bakhtech.com.ng'), '/');
    $paths = collect(['/', '/about', '/portfolio', '/pricing', '/booking', '/contact'])
        ->when(\App\Support\OnlineStoreSettings::enabled(), fn ($p) => $p->push('/online-store'));

    if (Schema::hasTable('pages')) {
        $cmsPaths = DB::table('pages')
            ->where('status', 'published')
            ->where('meta_robots', 'not like', '%noindex%')
            ->pluck('slug')
            ->map(fn ($slug) => $slug === 'home' ? '/' : '/'.trim((string) $slug, '/'));

        $paths = $paths->merge($cmsPaths);
    }

    $paths = $paths->merge(['/llms.txt', '/markdown-mirrors.txt']);

    $urls = $paths
        ->filter()
        ->unique()
        ->map(fn ($path) => '<url><loc>'.e($baseUrl.($path === '/' ? '' : $path)).'</loc><changefreq>weekly</changefreq><priority>'.($path === '/' ? '1.0' : '0.8').'</priority></url>')
        ->implode('');

    return response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'.$urls.'</urlset>', 200, [
        'Content-Type' => 'application/xml; charset=UTF-8',
    ]);
});
Route::post('/auth/login', [BakhtechApiController::class, 'login'])->middleware('throttle:5,1,admin-login:');
Route::post('/admin/login', [BakhtechApiController::class, 'login'])->middleware('throttle:5,1,admin-login:');
Route::post('/admin/password/forgot', [BakhtechApiController::class, 'requestAdminPasswordReset'])->middleware('throttle:3,1');
Route::post('/admin/password/reset', [BakhtechApiController::class, 'resetAdminPassword'])->middleware('throttle:5,1');
Route::post('/reviews/google/trustindex-webhook', [BakhtechApiController::class, 'googleReviewWebhook'])->middleware('throttle:webhook');
Route::post('/reviews/trustpilot/trustindex-webhook', [BakhtechApiController::class, 'trustpilotReviewWebhook'])->middleware('throttle:webhook');
Route::middleware('throttle:public-read')->group(function () {
    Route::get('/projects', [BakhtechApiController::class, 'publicProjects']);
    Route::get('/settings', [BakhtechApiController::class, 'publicSettings']);
    Route::get('/pages/{slug}', [BakhtechApiController::class, 'publicPage']);
    Route::get('/uploads/{filename}', [BakhtechApiController::class, 'uploadedMedia'])->where('filename', '[^/]+');
    Route::get('/reviews', [BakhtechApiController::class, 'publicReviews']);
    Route::get('/pricing', [PricingController::class, 'publicIndex']);
    Route::get('/booking/event-types', [BakhtechApiController::class, 'bookingEventTypes']);
    Route::get('/booking/calendars', [BakhtechApiController::class, 'bookingCalendars']);
    Route::get('/booking/calendars/{slug}', [BakhtechApiController::class, 'bookingCalendar']);
    Route::get('/booking/event-types/{slug}/availability', [BakhtechApiController::class, 'bookingAvailability']);
});
Route::post('/contact', [BakhtechApiController::class, 'submitContact'])->middleware(['throttle:public-write', 'throttle:3,1']);
Route::post('/store-leads', [\App\Http\Controllers\Api\StoreLeadController::class, 'store'])->middleware(['throttle:public-write', 'throttle:5,1']);
Route::get('/store-leads/status', [\App\Http\Controllers\Api\StoreLeadController::class, 'status'])->middleware('throttle:public-read');
Route::prefix('admin/online-store')->middleware([RequireAdminToken::class, 'admin.role:admin', 'throttle:admin-read'])->group(function () {
    $c = \App\Http\Controllers\Api\StoreLeadAdminController::class;
    Route::get('/leads', [$c, 'index']);
    Route::get('/leads/export', [$c, 'export']);
    Route::get('/leads/{id}', [$c, 'show'])->whereNumber('id');
    Route::get('/leads/{id}/images/{index}', [$c, 'image'])->whereNumber('id')->whereNumber('index');
    Route::patch('/leads/{id}', [$c, 'update'])->whereNumber('id')->middleware('throttle:admin-write');
    Route::delete('/leads/{id}', [$c, 'destroy'])->whereNumber('id')->middleware('throttle:admin-write');
    Route::get('/analytics', [$c, 'analytics']);
    Route::get('/analytics/active', [$c, 'active']);
    Route::get('/settings', [$c, 'settings']);
    Route::put('/settings', [$c, 'updateSettings'])->middleware('throttle:admin-write');
    Route::post('/test-email', [$c, 'testEmail'])->middleware('throttle:10,1');
});
Route::get('/crm/email/open/{token}', [CrmMarketingController::class, 'trackEmailOpen'])->where('token', '[A-Za-z0-9]{64}')->middleware('throttle:240,1');
Route::get('/crm/unsubscribe/{contact}', [CrmMarketingController::class, 'unsubscribe'])->name('crm.unsubscribe')->middleware(['signed', 'throttle:public-read'])->whereNumber('contact');
Route::post('/pricing/checkout', [PricingController::class, 'createDocumentFromPlan'])->middleware('throttle:public-write');
Route::post('/booking/bookings', [BakhtechApiController::class, 'bookPublicAppointment'])->middleware('throttle:10,1');
Route::post('/booking/payments/paystack/initialize', [BookingCmsController::class, 'initializePaystackPayment'])->middleware('throttle:20,1');
Route::post('/booking/payments/paystack/verify', [BookingCmsController::class, 'verifyPaystackPayment'])->middleware('throttle:30,1');
Route::get('/booking/google/callback', [BookingCmsController::class, 'googleCallback'])->middleware('throttle:20,1');
Route::post('/visits', [BakhtechApiController::class, 'trackVisit'])->middleware('throttle:60,1');
Route::get('/invoices/email/open/{token}', [InvoiceController::class, 'trackEmailOpen'])->middleware('throttle:240,1');
Route::get('/invoices/{token}', [InvoiceController::class, 'publicDocument'])->middleware('throttle:120,1');
Route::post('/invoices/{token}/events', [InvoiceController::class, 'trackPublicEvent'])->middleware('throttle:120,1');
Route::post('/invoices/{token}/quote-decision', [InvoiceController::class, 'decideQuote'])->middleware('throttle:20,1');
Route::post('/invoices/{token}/generate-invoice', [InvoiceController::class, 'generateInvoiceFromQuote'])->middleware('throttle:20,1');
Route::post('/invoices/{token}/payments/initialize', [InvoiceController::class, 'initializePublicPayment'])->middleware('throttle:invoice-payment');
Route::post('/invoices/{token}/payments/verify', [InvoiceController::class, 'verifyPublicPayment'])->middleware('throttle:30,1');
Route::get('/invoices/{token}/pdf', [InvoiceController::class, 'printablePdf'])->middleware('throttle:30,1');
Route::get('/invoices/{token}/receipt', [InvoiceController::class, 'publicReceipt'])->middleware('throttle:60,1');
Route::get('/invoices/{token}/receipt/pdf', [InvoiceController::class, 'receiptPdf'])->middleware('throttle:30,1');
Route::post('/invoices/payments/{gateway}/webhook', [InvoiceController::class, 'webhook'])->middleware('throttle:webhook');

Route::middleware([RequireAdminToken::class, 'throttle:admin-read'])->group(function () {
    Route::get('/admin/crm/demo', [CrmDemoController::class, 'status'])->middleware('admin.role:admin');
    Route::post('/admin/crm/demo', [CrmDemoController::class, 'seed'])->middleware(['admin.role:admin', 'throttle:admin-write']);
    Route::delete('/admin/crm/demo', [CrmDemoController::class, 'clear'])->middleware(['admin.role:admin', 'throttle:admin-write']);
    Route::get('/admin/crm/contacts', [CrmController::class, 'index']);
    Route::get('/admin/crm/contacts/{id}', [CrmController::class, 'show'])->whereNumber('id');
    Route::get('/admin/crm/overview', [CrmController::class, 'overview']);
    Route::get('/admin/crm/forms', [CrmController::class, 'forms']);
    Route::get('/admin/crm/deals', [CrmController::class, 'deals']);
    Route::get('/admin/crm/tasks', [CrmController::class, 'tasks']);
    Route::get('/admin/crm/projects', [CrmController::class, 'projects']);
    Route::get('/admin/crm/companies', [CrmController::class, 'companies']);
    Route::get('/admin/crm/export', [CrmController::class, 'export']);
    Route::get('/admin/crm/segments', [CrmMarketingController::class, 'segments']);
    Route::get('/admin/crm/saved-segments', [CrmMarketingController::class, 'savedSegments']);
    Route::get('/admin/crm/contacts/{id}/segments', [CrmMarketingController::class, 'contactSegments'])->whereNumber('id');
    Route::get('/admin/crm/campaigns', [CrmMarketingController::class, 'campaigns']);
    Route::get('/admin/crm/campaign-audience', [CrmMarketingController::class, 'campaignAudience']);
    Route::get('/admin/crm/campaigns/{id}/deliveries', [CrmMarketingController::class, 'campaignDeliveries'])->whereNumber('id');
    Route::get('/admin/crm/email-assets', [CrmMarketingController::class, 'emailAssets']);
    Route::get('/admin/crm/email-activities', [CrmMarketingController::class, 'emailActivities']);
    Route::get('/admin/crm/campaigns/{id}', [CrmMarketingController::class, 'campaign'])->whereNumber('id');
    Route::get('/admin/crm/automations', [CrmAutomationController::class, 'index']);
    Route::get('/admin/crm/automation-activity', [CrmAutomationController::class, 'activity']);
    Route::get('/admin/crm/automation-contacts', [CrmAutomationController::class, 'contacts']);
    Route::get('/admin/crm/automations/{id}', [CrmAutomationController::class, 'show'])->whereNumber('id');
    Route::get('/admin/crm/automations/{id}/runs', [CrmAutomationController::class, 'runs'])->whereNumber('id');
    Route::get('/admin/crm/email-programs', [CrmEmailProgramController::class, 'index']);
    Route::get('/admin/crm/email-programs/{id}', [CrmEmailProgramController::class, 'show'])->whereNumber('id');
    Route::get('/admin/crm/dashboard', [CrmMarketingController::class, 'dashboard']);
    Route::middleware(['throttle:admin-write', 'admin.role:staff'])->group(function () {
        Route::post('/admin/crm/contacts', [CrmController::class, 'store']);
        Route::put('/admin/crm/contacts/{id}', [CrmController::class, 'update'])->whereNumber('id');
        Route::post('/admin/crm/contacts/{id}/activities', [CrmController::class, 'activity'])->whereNumber('id');
        Route::post('/admin/crm/contacts/{id}/tasks', [CrmController::class, 'task'])->whereNumber('id');
        Route::put('/admin/crm/tasks/{id}', [CrmController::class, 'updateTask'])->whereNumber('id');
        Route::post('/admin/crm/deals', [CrmController::class, 'storeDeal']);
        Route::put('/admin/crm/deals/{id}', [CrmController::class, 'updateDeal'])->whereNumber('id');
        Route::post('/admin/crm/projects', [CrmController::class, 'storeProject']);
        Route::put('/admin/crm/projects/{id}', [CrmController::class, 'updateProject'])->whereNumber('id');
        Route::post('/admin/crm/companies', [CrmController::class, 'storeCompany']);
        Route::put('/admin/crm/companies/{id}', [CrmController::class, 'updateCompany'])->whereNumber('id');
        Route::post('/admin/crm/segments', [CrmMarketingController::class, 'saveSegment']);
        Route::post('/admin/crm/saved-segments', [CrmMarketingController::class, 'saveSavedSegment']);
        Route::put('/admin/crm/saved-segments/{id}', [CrmMarketingController::class, 'saveSavedSegment'])->whereNumber('id');
        Route::delete('/admin/crm/saved-segments/{id}', [CrmMarketingController::class, 'deleteSavedSegment'])->whereNumber('id');
        Route::put('/admin/crm/segments/{id}', [CrmMarketingController::class, 'saveSegment'])->whereNumber('id');
        Route::put('/admin/crm/contacts/{id}/segments', [CrmMarketingController::class, 'updateContactSegments'])->whereNumber('id');
        Route::put('/admin/crm/contacts/{id}/subscription', [CrmMarketingController::class, 'subscription'])->whereNumber('id');
        Route::post('/admin/crm/import', [CrmMarketingController::class, 'importContacts']);
        Route::post('/admin/crm/campaigns', [CrmMarketingController::class, 'saveCampaign']);
        Route::post('/admin/crm/email-assets', [CrmMarketingController::class, 'saveEmailAsset']);
        Route::put('/admin/crm/email-assets/{id}', [CrmMarketingController::class, 'saveEmailAsset'])->whereNumber('id');
        Route::delete('/admin/crm/email-assets/{id}', [CrmMarketingController::class, 'deleteEmailAsset'])->whereNumber('id');
        Route::put('/admin/crm/campaigns/{id}', [CrmMarketingController::class, 'saveCampaign'])->whereNumber('id');
        Route::post('/admin/crm/campaigns/{id}/launch', [CrmMarketingController::class, 'launch'])->whereNumber('id');
        Route::post('/admin/crm/campaigns/{id}/send-batch', [CrmMarketingController::class, 'sendBatch'])->whereNumber('id');
        Route::post('/admin/crm/campaigns/{id}/duplicate', [CrmMarketingController::class, 'duplicateCampaign'])->whereNumber('id');
        Route::delete('/admin/crm/campaigns/{id}', [CrmMarketingController::class, 'deleteCampaign'])->whereNumber('id');
        Route::post('/admin/crm/automations', [CrmAutomationController::class, 'save']);
        Route::post('/admin/crm/automations/preview', [CrmAutomationController::class, 'preview']);
        Route::patch('/admin/crm/automations/{id}/status', [CrmAutomationController::class, 'status'])->whereNumber('id');
        Route::post('/admin/crm/automations/{id}/runs/{run}/retry', [CrmAutomationController::class, 'retry'])->whereNumber('id')->whereNumber('run');
        Route::put('/admin/crm/automations/{id}', [CrmAutomationController::class, 'save'])->whereNumber('id');
        Route::post('/admin/crm/automations/{id}/duplicate', [CrmAutomationController::class, 'duplicate'])->whereNumber('id');
        Route::delete('/admin/crm/automations/{id}', [CrmAutomationController::class, 'destroy'])->whereNumber('id');
        Route::post('/admin/crm/email-programs', [CrmEmailProgramController::class, 'save']);
        Route::put('/admin/crm/email-programs/{id}', [CrmEmailProgramController::class, 'save'])->whereNumber('id');
        Route::delete('/admin/crm/email-programs/{id}', [CrmEmailProgramController::class, 'destroy'])->whereNumber('id');
        Route::post('/admin/crm/email-programs/{id}/enroll', [CrmEmailProgramController::class, 'enroll'])->whereNumber('id');
        Route::post('/admin/crm/email-programs/{id}/runs/{run}/retry', [CrmEmailProgramController::class, 'retry'])->whereNumber('id')->whereNumber('run');
    });
    Route::get('/auth/me', [BakhtechApiController::class, 'me']);
    Route::post('/auth/logout', [BakhtechApiController::class, 'logout']);

    Route::get('/admin/me', [BakhtechApiController::class, 'me']);
    Route::get('/admin/sessions', [BakhtechApiController::class, 'adminSessions']);
    Route::post('/admin/sessions/logout-all', [BakhtechApiController::class, 'logoutAllAdminSessions']);
    Route::delete('/admin/sessions/{id}', [BakhtechApiController::class, 'revokeAdminSession'])->whereNumber('id');
    Route::get('/admin/dashboard', [BakhtechApiController::class, 'dashboard']);
    Route::get('/admin/analytics', [BakhtechApiController::class, 'visitorAnalytics']);
    Route::get('/admin/seo/audit', [BakhtechApiController::class, 'seoAudit']);
    Route::get('/admin/projects', [BakhtechApiController::class, 'adminProjects']);
    Route::get('/admin/cms', [BakhtechApiController::class, 'cms']);
    Route::middleware('throttle:admin-write')->group(function () {
    Route::post('/admin/profile-users/{id}/save', [BakhtechApiController::class, 'updateAdminUser'])->middleware('admin.role:admin');
    Route::post('/admin/profile-users/{id}/password', [BakhtechApiController::class, 'updateAdminUserPassword'])->middleware('admin.role:admin');
    Route::post('/admin/profile-users/{id}/delete', [BakhtechApiController::class, 'deleteAdminUser'])->middleware('admin.role:admin');
    Route::post('/admin/users/{id}', [BakhtechApiController::class, 'updateAdminUser'])->middleware('admin.role:admin');
    Route::put('/admin/users/{id}', [BakhtechApiController::class, 'updateAdminUser'])->middleware('admin.role:admin');
    Route::post('/admin/users/{id}/password', [BakhtechApiController::class, 'updateAdminUserPassword'])->middleware('admin.role:admin');
    Route::put('/admin/users/{id}/password', [BakhtechApiController::class, 'updateAdminUserPassword'])->middleware('admin.role:admin');
    Route::post('/admin/users/{id}/two-factor/setup', [BakhtechApiController::class, 'setupAdminUserTwoFactor'])->middleware('admin.role:admin');
    Route::post('/admin/users/{id}/two-factor', [BakhtechApiController::class, 'enableAdminUserTwoFactor'])->middleware('admin.role:admin');
    Route::put('/admin/users/{id}/two-factor', [BakhtechApiController::class, 'enableAdminUserTwoFactor'])->middleware('admin.role:admin');
    Route::post('/admin/users/{id}/two-factor/disable', [BakhtechApiController::class, 'disableAdminUserTwoFactor'])->middleware('admin.role:admin');
    Route::delete('/admin/users/{id}/two-factor', [BakhtechApiController::class, 'disableAdminUserTwoFactor'])->middleware('admin.role:admin');
    Route::post('/admin/pages', [BakhtechApiController::class, 'createPage']);
    Route::put('/admin/pages/{id}', [BakhtechApiController::class, 'updatePage']);
    Route::delete('/admin/pages/{id}', [BakhtechApiController::class, 'deletePage']);
    Route::get('/admin/posts', [BakhtechApiController::class, 'adminPosts']);
    Route::post('/admin/posts', [BakhtechApiController::class, 'createPost']);
    Route::put('/admin/posts/{id}', [BakhtechApiController::class, 'updatePost']);
    Route::delete('/admin/posts/{id}', [BakhtechApiController::class, 'deletePost']);
    Route::post('/admin/reviews', [BakhtechApiController::class, 'createReview']);
    Route::put('/admin/reviews/{id}', [BakhtechApiController::class, 'updateReview']);
    Route::delete('/admin/reviews/{id}', [BakhtechApiController::class, 'deleteReview']);
    Route::get('/admin/reviews/google/connection', [BakhtechApiController::class, 'googleReviewConnection'])->middleware('admin.role:admin');
    Route::post('/admin/reviews/google/import', [BakhtechApiController::class, 'importGoogleReviews'])->middleware('admin.role:admin');
    Route::post('/admin/reviews/google/disconnect', [BakhtechApiController::class, 'disconnectGoogleReviews'])->middleware('admin.role:admin');
    Route::get('/admin/reviews/trustpilot/connection', [BakhtechApiController::class, 'trustpilotReviewConnection'])->middleware('admin.role:admin');
    Route::post('/admin/reviews/trustpilot/import', [BakhtechApiController::class, 'importTrustpilotReviews'])->middleware('admin.role:admin');
    Route::post('/admin/reviews/trustpilot/disconnect', [BakhtechApiController::class, 'disconnectTrustpilotReviews'])->middleware('admin.role:admin');
    Route::post('/admin/bookings', [BakhtechApiController::class, 'createBooking']);
    Route::put('/admin/bookings/{id}', [BakhtechApiController::class, 'updateBooking']);
    Route::put('/admin/settings', [BakhtechApiController::class, 'updateSettings']);
    Route::get('/admin/mail/settings', [MailSettingsController::class, 'show'])->middleware('admin.role:admin');
    Route::post('/admin/mail/settings', [MailSettingsController::class, 'update'])->middleware('admin.role:admin');
    Route::put('/admin/mail/settings', [MailSettingsController::class, 'update'])->middleware('admin.role:admin');
    Route::post('/admin/mail/test', [MailSettingsController::class, 'test'])->middleware(['admin.role:admin', 'throttle:5,1']);
    Route::get('/admin/mail/logs', [MailSettingsController::class, 'logs'])->middleware('admin.role:admin');
    Route::get('/admin/mail/logs/{id}', [MailSettingsController::class, 'log'])->whereNumber('id')->middleware('admin.role:admin');
    Route::post('/admin/mail/logs/clear', [MailSettingsController::class, 'clear'])->middleware('admin.role:admin');
    Route::delete('/admin/mail/logs', [MailSettingsController::class, 'clear'])->middleware('admin.role:admin');
    Route::get('/admin/incidents', [SiteIncidentController::class, 'index'])->middleware('admin.role:admin');
    Route::get('/admin/incidents/export', [SiteIncidentController::class, 'export'])->middleware('admin.role:admin');
    Route::post('/admin/incidents/clear', [SiteIncidentController::class, 'clear'])->middleware('admin.role:admin');
    Route::delete('/admin/incidents/clear', [SiteIncidentController::class, 'clear'])->middleware('admin.role:admin');
    Route::get('/admin/incidents/{id}', [SiteIncidentController::class, 'show'])->whereNumber('id')->middleware('admin.role:admin');
    Route::post('/admin/incidents/{id}/resolve', [SiteIncidentController::class, 'resolve'])->whereNumber('id')->middleware('admin.role:admin');
    Route::delete('/admin/incidents/{id}', [SiteIncidentController::class, 'destroy'])->whereNumber('id')->middleware('admin.role:admin');
    Route::post('/admin/incidents/check', [SiteIncidentController::class, 'runCheck'])->middleware(['admin.role:admin', 'throttle:10,1']);
    Route::post('/admin/incidents/client-report', [SiteIncidentController::class, 'clientReport'])->middleware(['admin.role:admin', 'throttle:30,1']);
    Route::get('/admin/redis/settings', [RedisSettingsController::class, 'show'])->middleware('admin.role:admin');
    Route::post('/admin/redis/settings', [RedisSettingsController::class, 'update'])->middleware('admin.role:admin');
    Route::put('/admin/redis/settings', [RedisSettingsController::class, 'update'])->middleware('admin.role:admin');
    Route::post('/admin/redis/test', [RedisSettingsController::class, 'test'])->middleware(['admin.role:admin', 'throttle:10,1']);
    Route::post('/admin/system/deploy', [SystemMaintenanceController::class, 'deploy'])->middleware('admin.role:admin');
    Route::get('/admin/system/recovery', [SystemMaintenanceController::class, 'status'])->middleware('admin.role:admin');
    Route::delete('/admin/system/recovery/backup', [SystemMaintenanceController::class, 'deleteBackup'])->middleware(['admin.role:admin', 'throttle:10,1']);
    Route::post('/admin/system/recovery', [SystemMaintenanceController::class, 'operation'])->middleware(['admin.role:admin', 'throttle:6,1']);
    Route::get('/admin/media', [BakhtechApiController::class, 'media']);
    Route::post('/admin/media', [BakhtechApiController::class, 'uploadMedia']);
    Route::post('/admin/media/chunk', [BakhtechApiController::class, 'uploadMediaChunk']);
    Route::post('/admin/media/base64', [BakhtechApiController::class, 'uploadMediaBase64']);
    Route::post('/admin/media/delete', [BakhtechApiController::class, 'deleteMediaFile']);
    Route::delete('/admin/media/{id}', [BakhtechApiController::class, 'deleteMedia']);
    Route::post('/admin/projects', [BakhtechApiController::class, 'createProject']);
    Route::post('/admin/projects/{id}/media', [BakhtechApiController::class, 'updateProjectMedia']);
    Route::post('/admin/projects/{id}/save', [BakhtechApiController::class, 'updateProject']);
    Route::put('/admin/projects/{id}', [BakhtechApiController::class, 'updateProject']);
    Route::delete('/admin/projects/{id}', [BakhtechApiController::class, 'deleteProject']);
    });

    Route::prefix('/admin/pricing')->middleware('throttle:60,1')->group(function () {
        Route::get('/', [PricingController::class, 'adminIndex']);
        Route::post('/categories', [PricingController::class, 'storeCategory'])->middleware('admin.role:manager');
        Route::put('/categories/{id}', [PricingController::class, 'updateCategory'])->middleware('admin.role:manager');
        Route::delete('/categories/{id}', [PricingController::class, 'destroyCategory'])->middleware('admin.role:admin');
        Route::post('/features', [PricingController::class, 'storeFeature'])->middleware('admin.role:manager');
        Route::put('/features/{id}', [PricingController::class, 'updateFeature'])->middleware('admin.role:manager');
        Route::delete('/features/{id}', [PricingController::class, 'destroyFeature'])->middleware('admin.role:admin');
        Route::post('/plans', [PricingController::class, 'storePlan'])->middleware('admin.role:manager');
        Route::put('/plans/{id}', [PricingController::class, 'updatePlan'])->middleware('admin.role:manager');
        Route::delete('/plans/{id}', [PricingController::class, 'destroyPlan'])->middleware('admin.role:admin');
    });

    Route::prefix('/admin/invoices')->middleware('throttle:60,1')->group(function () {
        Route::get('/overview', [InvoiceController::class, 'overview']);
        Route::get('/clients', [InvoiceController::class, 'clients']);
        Route::get('/documents', [InvoiceController::class, 'documents']);
        Route::get('/email-logs', [InvoiceController::class, 'emailLogs']);
        Route::get('/email-logs/{id}', [InvoiceController::class, 'emailLog']);
        Route::delete('/email-logs', [InvoiceController::class, 'clearEmailLogs'])->middleware('admin.role:admin');
        Route::post('/documents', [InvoiceController::class, 'createDocument']);
        Route::get('/documents/{id}', [InvoiceController::class, 'document']);
        Route::put('/documents/{id}', [InvoiceController::class, 'updateDocument']);
        Route::post('/documents/{id}/send', [InvoiceController::class, 'sendDocument']);
        Route::post('/documents/{id}/send-reminder', [InvoiceController::class, 'sendPaymentReminder']);
        Route::post('/documents/{id}/resend-initial', [InvoiceController::class, 'resendInitialNotification']);
        Route::post('/documents/{id}/payments', [InvoiceController::class, 'recordPayment']);
        Route::post('/documents/{id}/send-receipt', [InvoiceController::class, 'sendReceipt']);
        Route::post('/documents/{id}/payments/initialize', [InvoiceController::class, 'initializePayment']);
        Route::get('/export/json', [InvoiceController::class, 'exportToJSON']);
        Route::post('/import/json', [InvoiceController::class, 'importFromJSON']);
    });

    Route::prefix('/admin/booking')->middleware('throttle:60,1')->group(function () {
        Route::get('/dashboard/overview', [BookingCmsController::class, 'overview']);
        Route::get('/calendar-view', [BookingCmsController::class, 'calendarView']);
        Route::get('/activity', [BookingCmsController::class, 'activity']);

        Route::get('/calendars', [BookingCmsController::class, 'calendars']);
        Route::get('/calendars/{id}', [BookingCmsController::class, 'calendar']);
        Route::post('/calendars', [BookingCmsController::class, 'createCalendar'])->middleware('admin.role:manager');
        Route::put('/calendars/{id}', [BookingCmsController::class, 'updateCalendar'])->middleware('admin.role:manager');
        Route::delete('/calendars/{id}', [BookingCmsController::class, 'deleteCalendar'])->middleware('admin.role:admin');

        Route::get('/event-types', [BookingCmsController::class, 'eventTypes']);
        Route::post('/event-types', [BookingCmsController::class, 'createEventType'])->middleware('admin.role:manager');
        Route::put('/event-types/{id}', [BookingCmsController::class, 'updateEventType'])->middleware('admin.role:manager');

        Route::get('/bookings', [BookingCmsController::class, 'bookings']);
        Route::get('/bookings/{id}', [BookingCmsController::class, 'booking']);
        Route::post('/bookings', [BookingCmsController::class, 'createBooking'])->middleware('admin.role:staff');
        Route::put('/bookings/{id}', [BookingCmsController::class, 'updateBooking'])->middleware('admin.role:staff');
        Route::post('/bookings/bulk-delete', [BookingCmsController::class, 'deleteBookings'])->middleware('admin.role:admin');
        Route::delete('/bookings/{id}', [BookingCmsController::class, 'deleteBooking'])->middleware('admin.role:admin');
        Route::put('/bookings/{id}/status', [BookingCmsController::class, 'updateBookingStatus'])->middleware('admin.role:staff');
        Route::post('/bookings/{id}/reschedule', [BookingCmsController::class, 'rescheduleBooking'])->middleware('admin.role:staff');
        Route::post('/bookings/{id}/cancel', [BookingCmsController::class, 'cancelBooking'])->middleware('admin.role:staff');

        Route::get('/availability', [BookingCmsController::class, 'availability']);
        Route::post('/availability', [BookingCmsController::class, 'saveAvailability'])->middleware('admin.role:manager');
        Route::post('/availability/blackouts', [BookingCmsController::class, 'createBlackout'])->middleware('admin.role:manager');
        Route::post('/availability/check', [BookingCmsController::class, 'checkAvailability']);

        Route::get('/settings', [BookingCmsController::class, 'settings']);
        Route::put('/settings', [BookingCmsController::class, 'updateSettings'])->middleware('admin.role:admin');
        Route::get('/google/oauth-url', [BookingCmsController::class, 'googleOauthUrl'])->middleware('admin.role:admin');
        Route::get('/google/calendars', [BookingCmsController::class, 'googleCalendars'])->middleware('admin.role:admin');
        Route::put('/google/calendar', [BookingCmsController::class, 'selectGoogleCalendar'])->middleware('admin.role:admin');
    });
});
