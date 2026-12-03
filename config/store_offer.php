<?php

/*
 * The online store package sold on /online-store.
 * Keep in step with frontend/src/data/online-store.ts (the page shows these numbers).
 */
return [
    'name' => 'Online store package',
    'price' => (int) env('STORE_OFFER_PRICE', 135000),
    'deposit_percent' => (int) env('STORE_OFFER_DEPOSIT_PERCENT', 50),
    'delivery_time' => env('STORE_OFFER_DELIVERY', '3–5 working days'),
    'renewal_price' => (int) env('STORE_OFFER_RENEWAL', 35000),
];
