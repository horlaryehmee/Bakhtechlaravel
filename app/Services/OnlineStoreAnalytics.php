<?php

namespace App\Services;

use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Visitor analytics for the /online-store funnel (Admin → Online store → Analytics),
 * built from the site's own `visits` table (page views, sessions and time on page via
 * the visit tracker's 15-second heartbeats) and the `store_leads` table.
 */
class OnlineStoreAnalytics
{
    public const RANGES = ['today' => 'Today', '7d' => 'Last 7 days', '30d' => 'Last 30 days', '90d' => 'Last 90 days'];

    /** Seen within this many seconds counts as "on the page now" (heartbeats arrive every 15s). */
    public const ACTIVE_WINDOW = 120;

    /** A landing visit that viewed no other page and left within this time is a bounce. */
    public const BOUNCE_SECONDS = 15;

    private const STEPS = ['landing' => 'Viewed the page', 'form' => 'Opened the form', 'thanks' => 'Sent the form'];

    /** Timestamps go out as ISO 8601 with their zone, so browsers show local times correctly. */
    public static function iso(mixed $value): ?string
    {
        return $value ? CarbonImmutable::parse((string) $value, config('app.timezone'))->toIso8601String() : null;
    }

    public static function step(string $path): ?string
    {
        $path = strtok($path, '?#') ?: $path;

        return match (true) {
            $path === '/online-store' || $path === '/online-store/' => 'landing',
            str_starts_with($path, '/online-store/start') => 'form',
            str_starts_with($path, '/online-store/thank-you') => 'thanks',
            default => null,
        };
    }

    public function report(string $range = '7d'): array
    {
        $range = isset(self::RANGES[$range]) ? $range : '7d';
        $now = CarbonImmutable::now();
        $start = match ($range) {
            'today' => $now->startOfDay(),
            '30d' => $now->subDays(29)->startOfDay(),
            '90d' => $now->subDays(89)->startOfDay(),
            default => $now->subDays(6)->startOfDay(),
        };

        $rows = $this->funnelVisits($start, $now);
        $sessions = $rows->groupBy('session_id');

        // Sessions that started on the landing page: did they bounce?
        $landingSessions = $sessions->filter(fn ($v) => $v->contains('step', 'landing'));
        $sitewidePages = $landingSessions->isEmpty() ? collect() : DB::table('visits')
            ->whereIn('session_id', $landingSessions->keys()->take(5000)->all())
            ->where('created_at', '>=', $start)
            ->selectRaw('session_id, COUNT(*) as pages')->groupBy('session_id')->pluck('pages', 'session_id');
        $bounces = $landingSessions->filter(function ($v, $sid) use ($sitewidePages) {
            return (int) ($sitewidePages[$sid] ?? 1) <= 1 && (int) $v->sum('duration_seconds') < self::BOUNCE_SECONDS;
        })->count();

        $stepSessions = collect(self::STEPS)->map(fn ($label, $key) => $sessions->filter(fn ($v) => $v->contains('step', $key))->count());
        $leads = Schema::hasTable('store_leads')
            ? DB::table('store_leads')->where('status', '!=', 'spam')->whereBetween('created_at', [$start, $now])
            : null;
        $leadCount = $leads ? (clone $leads)->count() : 0;

        $sessionTimes = $sessions->map(fn ($v) => (int) $v->sum('duration_seconds'));
        $landingViews = $rows->where('step', 'landing');

        return [
            'range' => $range,
            'ranges' => self::RANGES,
            'period' => ['start' => $start->toDateString(), 'end' => $now->toDateString()],
            'summary' => [
                'page_views' => $rows->count(),
                'visitors' => $rows->pluck('visitor_id')->filter()->unique()->count(),
                'sessions' => $sessions->count(),
                'leads' => $leadCount,
                'conversion_rate' => $stepSessions['landing'] ? round(min($leadCount, $stepSessions['landing']) / $stepSessions['landing'] * 100, 1) : 0,
                'avg_time_on_page' => $landingViews->count() ? (int) round($landingViews->avg('duration_seconds')) : 0,
                'avg_session_time' => $sessionTimes->count() ? (int) round($sessionTimes->avg()) : 0,
                'bounce_rate' => $landingSessions->count() ? round($bounces / $landingSessions->count() * 100, 1) : 0,
                'active_now' => $this->active()->count(),
            ],
            'funnel' => collect(self::STEPS)->map(function ($label, $key) use ($stepSessions, $rows) {
                $views = $rows->where('step', $key);

                return [
                    'key' => $key,
                    'label' => $label,
                    'sessions' => $stepSessions[$key],
                    'rate' => $stepSessions['landing'] ? round($stepSessions[$key] / $stepSessions['landing'] * 100, 1) : 0,
                    'avg_time' => $views->count() ? (int) round($views->avg('duration_seconds')) : 0,
                ];
            })->values(),
            'devices' => $this->share($sessions->map(fn ($v) => ucfirst($v->first()->device_type ?: 'unknown'))),
            'states' => $this->share($sessions->map(function ($v) {
                $first = $v->first();
                $state = $first->region ?: ($first->city ?: 'Unknown');

                return $first->country && $state !== 'Unknown' ? "{$state}, {$first->country}" : ($first->country ?: 'Unknown');
            }), 10),
            'cities' => $this->share($sessions->map(fn ($v) => $v->first()->city ?: 'Unknown'), 8),
            'sources' => $this->share($sessions->map(fn ($v) => $v->first()->source ?: 'Direct'), 8),
            'browsers' => $this->share($sessions->map(fn ($v) => $v->first()->browser ?: 'Unknown'), 6),
            'trend' => $this->trend($rows, $leads, $start, $now, $range),
            'active' => $this->active()->values(),
            'recent' => $sessions->sortByDesc(fn ($v) => $v->max('created_at'))->take(25)->map(fn ($v, $sid) => [
                'started_at' => self::iso($v->min('created_at')),
                'steps' => $v->pluck('step')->unique()->values(),
                'reached' => collect(['thanks', 'form', 'landing'])->first(fn ($s) => $v->contains('step', $s)),
                'time' => (int) $v->sum('duration_seconds'),
                'pages' => $v->count(),
                'device' => ucfirst($v->first()->device_type ?: 'unknown'),
                'location' => $this->place($v->first()),
                'source' => $v->first()->source ?: 'Direct',
                'returning' => $this->isReturning($v->first()),
            ])->values(),
        ];
    }

    /** Sessions on the funnel right now, with the step they're on. */
    public function active(): Collection
    {
        if (! $this->ready()) {
            return collect();
        }
        $since = now()->subSeconds(self::ACTIVE_WINDOW);

        return $this->baseQuery()
            ->where('last_seen_at', '>=', $since)
            ->orderByDesc('last_seen_at')
            ->get()
            ->groupBy('session_id')
            ->map(function ($v) {
                $current = $v->sortByDesc('last_seen_at')->first();

                return [
                    'step' => self::STEPS[self::step($current->path)] ?? $current->path,
                    'path' => $current->path,
                    'time_on_page' => (int) $current->duration_seconds,
                    'device' => ucfirst($current->device_type ?: 'unknown'),
                    'browser' => $current->browser ?: 'Unknown',
                    'location' => $this->place($current),
                    'source' => $current->source ?: 'Direct',
                    'last_seen_at' => self::iso($current->last_seen_at),
                ];
            });
    }

    private function funnelVisits(CarbonImmutable $start, CarbonImmutable $end): Collection
    {
        if (! $this->ready()) {
            return collect();
        }

        return $this->baseQuery()
            ->whereBetween('created_at', [$start, $end])
            ->orderBy('created_at')
            ->limit(100000)
            ->get()
            ->map(function ($row) {
                $row->step = self::step($row->path);

                return $row;
            })
            ->filter(fn ($row) => $row->step !== null)
            ->values();
    }

    private function baseQuery()
    {
        $columns = ['session_id', 'visitor_id', 'path', 'duration_seconds', 'device_type', 'browser', 'country', 'city', 'source', 'source_type', 'created_at', 'last_seen_at'];
        if (Schema::hasColumn('visits', 'region')) {
            $columns[] = 'region';
        }

        return DB::table('visits')
            ->select($columns)
            ->where('path', 'like', '/online-store%')
            ->where('path', 'not like', '/online-store-media%')
            ->whereNotNull('session_id')->where('session_id', '!=', '')
            ->where(fn ($q) => $q->whereNull('device_type')->orWhere('device_type', '!=', 'bot'));
    }

    private function ready(): bool
    {
        return Schema::hasTable('visits') && Schema::hasColumn('visits', 'session_id') && Schema::hasColumn('visits', 'last_seen_at');
    }

    private function place(object $row): string
    {
        return collect([$row->city ?? null, $row->region ?? null, $row->country ?? null])
            ->filter()->unique()->implode(', ') ?: 'Unknown';
    }

    private function isReturning(object $row): bool
    {
        return $row->visitor_id && DB::table('visits')->where('visitor_id', $row->visitor_id)->where('created_at', '<', $row->created_at)
            ->where('session_id', '!=', $row->session_id)->exists();
    }

    /** Count + percentage per value, biggest first. */
    private function share(Collection $values, int $limit = 5): array
    {
        $total = max(1, $values->count());

        return $values->countBy()->sortDesc()->take($limit)->map(fn ($count, $name) => [
            'name' => (string) $name,
            'count' => $count,
            'share' => round($count / $total * 100, 1),
        ])->values()->all();
    }

    private function trend(Collection $rows, $leads, CarbonImmutable $start, CarbonImmutable $end, string $range): array
    {
        $hourly = $range === 'today';
        $key = fn ($date) => CarbonImmutable::parse($date)->format($hourly ? 'Y-m-d H:00' : 'Y-m-d');
        $views = $rows->groupBy(fn ($r) => $key($r->created_at));
        $leadRows = $leads ? (clone $leads)->pluck('created_at')->groupBy(fn ($d) => $key($d)) : collect();

        $points = [];
        for ($t = $start; $t <= $end; $t = $hourly ? $t->addHour() : $t->addDay()) {
            $k = $t->format($hourly ? 'Y-m-d H:00' : 'Y-m-d');
            $bucket = $views->get($k, collect());
            $points[] = [
                'label' => $hourly ? $t->format('ga') : $t->format('j M'),
                'views' => $bucket->count(),
                'visitors' => $bucket->pluck('visitor_id')->filter()->unique()->count(),
                'leads' => $leadRows->get($k, collect())->count(),
            ];
        }

        return $points;
    }
}
