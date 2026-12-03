<?php

namespace App\Support;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Admin-controlled settings for the /online-store page (Admin → Online store),
 * kept in the shared `settings` table.
 */
class OnlineStoreSettings
{
    public const KEYS = [
        'enabled' => 'online_store_enabled',
        'admin_email_enabled' => 'online_store_admin_email_enabled',
        'admin_recipients' => 'online_store_admin_recipients',
        'client_email_enabled' => 'online_store_client_email_enabled',
        'client_subject' => 'online_store_client_subject',
        'client_message' => 'online_store_client_message',
    ];

    public const PLACEHOLDERS = ['first_name', 'name', 'business_name', 'reference', 'price', 'deposit', 'balance', 'delivery_time', 'renewal_price', 'phone', 'email'];

    public static function defaults(): array
    {
        return [
            'enabled' => true,
            'admin_email_enabled' => true,
            'admin_recipients' => '',
            'client_email_enabled' => true,
            'client_subject' => 'We received your online store request ({reference})',
            'client_message' => "Hi {first_name},\n\n"
                ."Thank you for your interest in our online store package. We have received your details (reference {reference}) and someone from our team will contact you shortly.\n\n"
                ."Here is how it works:\n"
                ."1. We confirm what your store needs.\n"
                ."2. You pay {deposit} to start (the 50% deposit).\n"
                ."3. In {delivery_time} we set up your store, your product categories and your first few products from photos you share.\n"
                ."4. You pay the balance of {balance} and we give you your own login to add the rest of your products.\n\n"
                ."To move faster, reply to this email or send us on WhatsApp a few product photos with their names and prices, and your logo if you have one.\n\n"
                ."Bakhtech Solutions",
        ];
    }

    public static function all(): array
    {
        $stored = Schema::hasTable('settings')
            ? DB::table('settings')->whereIn('key', array_values(self::KEYS))->pluck('value', 'key')
            : collect();
        $out = self::defaults();
        foreach (self::KEYS as $name => $key) {
            if (! $stored->has($key)) {
                continue;
            }
            $value = (string) $stored[$key];
            $out[$name] = is_bool($out[$name]) ? $value === '1' : $value;
        }

        return $out;
    }

    public static function get(string $name): mixed
    {
        return self::all()[$name];
    }

    public static function enabled(): bool
    {
        return (bool) self::get('enabled');
    }

    public static function save(array $values): array
    {
        foreach ($values as $name => $value) {
            if (! isset(self::KEYS[$name])) {
                continue;
            }
            DB::table('settings')->updateOrInsert(
                ['key' => self::KEYS[$name]],
                ['value' => is_bool($value) ? ($value ? '1' : '0') : (string) $value, 'updated_at' => now(), 'created_at' => now()]
            );
        }

        return self::all();
    }

    /** Admin notification recipients: the page's own list, else the site contact email. */
    public static function adminRecipients(): array
    {
        $list = collect(preg_split('/[\s,;]+/', (string) self::get('admin_recipients')))->filter(fn ($e) => filter_var($e, FILTER_VALIDATE_EMAIL))->values();
        if ($list->isNotEmpty()) {
            return $list->all();
        }
        $settings = DB::table('settings')->pluck('value', 'key');
        $fallback = strtolower(trim((string) ($settings['contactEmail'] ?? $settings['company_email'] ?? config('mail.from.address') ?? '')));

        return filter_var($fallback, FILTER_VALIDATE_EMAIL) ? [$fallback] : [];
    }

    /** Replace {placeholders} with the lead's details. */
    public static function render(string $template, object $lead): string
    {
        $money = fn (int $n) => '₦'.number_format($n);
        $price = (int) config('store_offer.price');
        $deposit = (int) round($price * (int) config('store_offer.deposit_percent') / 100);
        $values = [
            'first_name' => explode(' ', trim((string) $lead->name))[0],
            'name' => (string) $lead->name,
            'business_name' => (string) ($lead->business_name ?: 'your business'),
            'reference' => (string) $lead->reference,
            'price' => $money($price),
            'deposit' => $money($deposit),
            'balance' => $money($price - $deposit),
            'delivery_time' => (string) config('store_offer.delivery_time'),
            'renewal_price' => $money((int) config('store_offer.renewal_price')),
            'phone' => (string) $lead->phone,
            'email' => (string) $lead->email,
        ];

        return preg_replace_callback('/\{(\w+)\}/', fn ($m) => $values[$m[1]] ?? $m[0], $template);
    }
}
