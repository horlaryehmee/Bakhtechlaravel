<?php

namespace App\Services;

use App\Support\OnlineStoreSettings;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;

/**
 * Automatic emails for online store leads: a notification to the team and a
 * confirmation to the client. Both can be switched off in Admin → Online store.
 */
class OnlineStoreMailer
{
    public function sendAll(object $lead): void
    {
        $this->sendAdmin($lead);
        $this->sendClient($lead);
    }

    /** @return bool whether an email was sent */
    public function sendAdmin(object $lead, ?array $to = null): bool
    {
        if ($to === null && ! OnlineStoreSettings::get('admin_email_enabled')) {
            return false;
        }
        $to ??= OnlineStoreSettings::adminRecipients();
        if (! $to) {
            DB::table('store_leads')->where('id', $lead->id)->update(['status' => 'missing_recipient', 'updated_at' => now()]);

            return false;
        }

        $rows = collect(explode("\n", (string) $lead->summary))->map(function ($line) {
            [$k, $v] = array_pad(explode(': ', $line, 2), 2, '');

            return '<tr><td style="padding:7px 14px 7px 0;color:#6b6a66;white-space:nowrap;vertical-align:top">'.e($k).'</td><td style="padding:7px 0;color:#111">'.nl2br(e($v)).'</td></tr>';
        })->implode('');
        $photos = count(json_decode((string) ($lead->product_images ?? '[]'), true) ?: []);
        $body = '<p style="margin:0 0 4px;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#6b6a66">New online store lead</p>'
            .'<h1 style="margin:0 0 6px;font-size:22px;color:#111">'.e($lead->name).($lead->business_name ? ' · '.e($lead->business_name) : '').'</h1>'
            .'<p style="margin:0 0 18px;color:#6b6a66">'.e($lead->email).' · '.e($lead->phone).' · Ref '.e($lead->reference).'</p>'
            .'<table style="border-collapse:collapse;font-size:14px">'.$rows.'</table>'
            .($photos ? '<p style="margin:16px 0 0;color:#111">'.$photos.' product photo'.($photos > 1 ? 's' : '').' attached to this lead. View them in Admin → Online store.</p>' : '')
            .'<p style="margin:22px 0 0"><a href="https://wa.me/'.e($this->waNumber($lead->phone)).'" style="display:inline-block;background:#111;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">Message on WhatsApp</a>'
            .' <a href="'.e(rtrim((string) config('app.url'), '/').'/admin/dashboard').'" style="display:inline-block;margin-left:8px;color:#111">Open admin</a></p>';
        $text = "New online store lead {$lead->reference}\n{$lead->name} <{$lead->email}>\n\n{$lead->summary}";

        try {
            Mail::html($this->layout($body), function ($m) use ($to, $lead, $text) {
                $m->to($to)->replyTo($lead->email, $lead->name)
                    ->subject('New online store lead: '.$lead->name.($lead->business_name ? ' ('.$lead->business_name.')' : ''))
                    ->getHeaders()->addTextHeader('X-Bakhtech-Source', 'online-store');
                $m->getSymfonyMessage()->text($text);
            });
            DB::table('store_leads')->where('id', $lead->id)->update(['status' => 'notified', 'notified_at' => now(), 'updated_at' => now()]);

            return true;
        } catch (\Throwable $e) {
            report($e);
            DB::table('store_leads')->where('id', $lead->id)->update(['status' => 'notification_failed', 'updated_at' => now()]);

            return false;
        }
    }

    /** @return bool whether an email was sent */
    public function sendClient(object $lead, ?string $to = null, ?array $settings = null): bool
    {
        $settings ??= OnlineStoreSettings::all();
        if ($to === null && ! $settings['client_email_enabled']) {
            return false;
        }
        $to ??= $lead->email;
        $subject = OnlineStoreSettings::render($settings['client_subject'], $lead);
        $message = OnlineStoreSettings::render($settings['client_message'], $lead);
        $reply = OnlineStoreSettings::adminRecipients()[0] ?? null;

        $body = '<div style="font-size:15px;line-height:1.6;color:#2b2b2b">'.nl2br(e($message)).'</div>'
            .'<p style="margin:24px 0 0"><a href="https://wa.me/2347086372833?text='.rawurlencode('Hello Bakhtech, my reference is '.$lead->reference.'.').'" style="display:inline-block;background:#111;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">Chat with us on WhatsApp</a></p>';

        try {
            Mail::html($this->layout($body), function ($m) use ($to, $subject, $message, $reply) {
                $m->to($to)->subject($subject);
                if ($reply) {
                    $m->replyTo($reply, 'Bakhtech Solutions');
                }
                $m->getHeaders()->addTextHeader('X-Bakhtech-Source', 'online-store-client');
                $m->getSymfonyMessage()->text($message);
            });
            if ($to === $lead->email) {
                DB::table('store_leads')->where('id', $lead->id)->update(['client_notified_at' => now(), 'updated_at' => now()]);
            }

            return true;
        } catch (\Throwable $e) {
            report($e);

            return false;
        }
    }

    private function layout(string $body): string
    {
        $logo = rtrim((string) config('app.url'), '/').'/bakhtech-logo-light.png';

        return '<div style="background:#efeee8;padding:28px 12px;font-family:Arial,Helvetica,sans-serif">'
            .'<div style="max-width:600px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden">'
            .'<div style="padding:20px 28px;border-bottom:1px solid #eee"><img src="'.e($logo).'" alt="Bakhtech Solutions" height="34" style="height:34px"></div>'
            .'<div style="padding:28px">'.$body.'</div>'
            .'<div style="padding:16px 28px;background:#fafaf7;color:#6b6a66;font-size:12px">Bakhtech Solutions · +234 708 637 2833 · solutions@bakhtech.com.ng</div>'
            .'</div></div>';
    }

    private function waNumber(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone);

        return str_starts_with($digits, '0') ? '234'.substr($digits, 1) : $digits;
    }
}
