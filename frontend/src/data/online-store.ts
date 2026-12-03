/*
 * Content for the /online-store sales page.
 * Keep the offer in step with config/store_offer.php (the CRM deal value uses it).
 */
export const offer = {
  price: 135000,
  depositPercent: 50,
  deliveryTime: '3–5 working days',
  renewalPrice: 35000,
}

export const naira = (amount: number) => `₦${amount.toLocaleString('en-NG')}`
export const deposit = Math.round((offer.price * offer.depositPercent) / 100)
export const balance = offer.price - deposit

export const contact = {
  phone: '+234 708 637 2833',
  tel: '+2347086372833',
  whatsapp: '2347086372833',
  email: 'solutions@bakhtech.com.ng',
  address: 'Eti Osa, Lekki, Lagos',
}

export const whatsappLink = (text = 'Hello Bakhtech, I want to ask about the online store.') =>
  `https://wa.me/${contact.whatsapp}?text=${encodeURIComponent(text)}`

export const shot = (file: string) => `/online-store-media/${file}`

export const included: { title: string; icon: 'globe' | 'cart' | 'chart'; items: string[] }[] = [
  {
    title: 'Setup & hosting',
    icon: 'globe',
    items: [
      'Website designed with your logo and colours',
      'Free .com.ng domain for the first year',
      'Free hosting for the first year',
      'Your product categories set up for you',
      'Your first few products added from photos you share',
      'Payments and delivery fees set up for you',
      'Your own login to add the rest of your products',
    ],
  },
  {
    title: 'Selling',
    icon: 'cart',
    items: [
      'Unlimited products and categories',
      'Search, filters and sorting for customers',
      'Sizes, colours and other options with their own prices',
      'WhatsApp order button on every product',
      'Checkout with Paystack, bank transfer or pay on delivery',
      'Delivery fees by state, free delivery and pickup',
      'Discount codes and sale prices',
      'Digital products (e-books, courses, files)',
    ],
  },
  {
    title: 'Managing',
    icon: 'chart',
    items: [
      'Dashboard that works on your phone',
      'Orders with status and payment tracking',
      'New order alerts and email notifications',
      'Customer list with order history',
      'Visitor and sales reports',
      'Product reviews you approve',
      'Ready for Google and social media sharing',
      'Two-step login for security',
    ],
  },
]

export const faqs: [string, string][] = [
  ['How much does it cost?', `A one-time payment of ${naira(offer.price)}. You pay ${naira(deposit)} (${offer.depositPercent}%) to start and the balance of ${naira(balance)} when your store is ready.`],
  ['What is included in the price?', 'The website with your logo and colours, your .com.ng domain and hosting for the first year, your product categories and first few products set up for you, and your own login to the dashboard.'],
  ['Who adds my products?', 'You do, from your own dashboard, so you stay in control of your prices and stock. Share a few product photos with names and prices and we set up your categories and first products for you, so you can see how it works. Then you add the rest whenever you like.'],
  ['How long does it take?', `Your store is delivered in ${offer.deliveryTime} after the deposit is paid and we receive your logo and details.`],
  ['What happens after the first year?', `Domain and hosting renew at ${naira(offer.renewalPrice)} per year to keep the website online. There is no other yearly fee. The website is yours.`],
  ['Can I use a domain I already own?', 'Yes. Tell us in the form and we will connect your existing domain instead.'],
  ['Do I need any technical knowledge?', 'No. You add products, change prices and manage orders from a simple dashboard on your phone or laptop.'],
  ['How do my customers pay?', 'Through Paystack (card, bank transfer, USSD), direct bank transfer with receipt upload, pay on delivery, or by ordering on WhatsApp. Paystack payments go straight to your own account.'],
  ['How many products can I add?', 'As many as you want. Photos are resized automatically so your store stays fast on any phone.'],
  ['Do I own the website?', 'Yes. Your website, products, customers and orders belong to you.'],
  ['I need something different.', 'We also build custom websites, booking websites and web apps.'],
]

/* Lead form options (must match StoreLeadController::OPTIONS). */
export const options = {
  business_type: [
    ['fashion', 'Fashion & clothing'], ['beauty', 'Hair & beauty'], ['electronics', 'Phones & gadgets'], ['food', 'Food, cakes & gifts'],
    ['home', 'Home & furniture'], ['digital', 'Digital products'], ['general', 'General store'], ['other', 'Something else'],
  ],
  current_channel: [['instagram', 'Instagram / Facebook'], ['whatsapp', 'WhatsApp'], ['physical', 'Physical shop'], ['website', 'Old website'], ['starting', 'Just starting']],
  ordering: [['both', 'Both'], ['online', 'Pay online on the website'], ['whatsapp', 'Order through WhatsApp'], ['unsure', 'Not sure yet']],
  product_count: [['lt20', 'Under 20'], ['20-100', '20 to 100'], ['100+', 'Over 100']],
  has_domain: [['no', 'No, I need one'], ['yes', 'Yes, I have one']],
  timeline: [['asap', 'This week'], ['month', 'This month'], ['later', 'Later'], ['browse', 'Just asking']],
  contact_pref: [['whatsapp', 'WhatsApp'], ['call', 'Phone call'], ['email', 'Email']],
} as const satisfies Record<string, readonly (readonly [string, string])[]>
