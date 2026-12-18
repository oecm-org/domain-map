import type {
  Component,
  DataStore,
  Dataset,
  Deployment,
  DeploymentResource,
  Document,
  Flow,
  Interaction,
  Step,
} from '@domain-map/core';
import { stringify } from 'yaml';
import { toOecm } from './oecm.ts';

// A fictional online marketplace, large enough to show how the viewer copes with a system of a
// couple of hundred components: eleven domains that each hold services, data stores, topics,
// jobs and functions, calling one another along realistic lines, with outside systems, flows in
// phases and contracts for most public services. Every name and value is made up.

/** A service: its id, name, purpose, the operations it offers and what it is written in. */
type ServiceSpec = [id: string, name: string, purpose: string, operations: string[], tech: string];
/** A data store: id, name, engine, the service that owns it, its tables and its kind. */
type StoreSpec = [
  id: string,
  name: string,
  engine: string,
  owner: string,
  tables: string[],
  kind?: 'cache',
];
/** A topic: id, name, the service that publishes on it and the event it carries. */
type TopicSpec = [id: string, name: string, producer: string, event: string];
/** A job or a function: id, name, purpose, what it is written in and what it calls. */
type WorkerSpec = [
  id: string,
  name: string,
  purpose: string,
  tech: string,
  uses: string[],
  kind: 'job' | 'function',
];
/** What customers or sellers run: id, name, kind, purpose, technology and what it calls. */
type ClientSpec = [
  id: string,
  name: string,
  kind: 'web-client' | 'mobile-client',
  purpose: string,
  tech: string,
];

interface DomainSpec {
  id: string;
  name: string;
  description: string;
  /** The first three are the domain's public APIs, which other domains call. */
  services: ServiceSpec[];
  stores: StoreSpec[];
  topics: TopicSpec[];
  workers: WorkerSpec[];
  clients?: ClientSpec[];
  /** The domains whose public APIs it calls. */
  calls: string[];
  /** The topics of other domains it listens to. */
  listens: string[];
}

const DOMAINS: DomainSpec[] = [
  {
    id: 'storefront',
    name: 'Storefront',
    description: 'Where customers browse, search and buy, on the web and in the mobile apps.',
    clients: [
      [
        'web-shop',
        'Web shop',
        'web-client',
        'Lets customers browse and buy in the browser.',
        'TypeScript/Next.js',
      ],
      [
        'ios-app',
        'iOS app',
        'mobile-client',
        'Lets customers browse and buy on iPhones.',
        'Swift/SwiftUI',
      ],
      [
        'android-app',
        'Android app',
        'mobile-client',
        'Lets customers browse and buy on Android phones.',
        'Kotlin/Jetpack Compose',
      ],
    ],
    services: [
      [
        'storefront-api',
        'Storefront API',
        'Puts together the pages the shop and the apps show.',
        ['Get home page', 'Get product page', 'Get basket page', 'Get order page'],
        'TypeScript/NestJS',
      ],
      [
        'recommendation-service',
        'Recommendation service',
        'Suggests products from what a customer looked at and bought.',
        ['Get recommendations', 'Record product view'],
        'Python/FastAPI',
      ],
      [
        'review-service',
        'Review service',
        'Keeps the reviews customers write about products.',
        ['List reviews', 'Add review', 'Hide review'],
        'Kotlin/Spring Boot',
      ],
      [
        'content-service',
        'Content service',
        'Serves the banners and landing pages of the shop.',
        ['Get landing page', 'Get banners'],
        'TypeScript/NestJS',
      ],
      [
        'wishlist-service',
        'Wishlist service',
        'Keeps the products customers want to buy later.',
        ['Get wishlist', 'Add to wishlist'],
        'Go',
      ],
      [
        'session-service',
        'Session service',
        'Keeps the sessions of signed-in and guest customers.',
        ['Start session', 'Get session'],
        'Go',
      ],
      [
        'feature-flag-service',
        'Feature flag service',
        'Turns features of the shop on and off per audience.',
        ['Get flags'],
        'Go',
      ],
      [
        'image-service',
        'Image service',
        'Serves product images in the sizes the pages need.',
        ['Get image'],
        'Rust',
      ],
    ],
    stores: [
      [
        'review-database',
        'Review database',
        'MongoDB',
        'review-service',
        ['reviews', 'review_votes'],
      ],
      [
        'content-database',
        'Content database',
        'PostgreSQL',
        'content-service',
        ['pages', 'banners'],
      ],
      ['session-cache', 'Session cache', 'Redis', 'session-service', ['sessions'], 'cache'],
      ['wishlist-database', 'Wishlist database', 'DynamoDB', 'wishlist-service', ['wishlists']],
    ],
    topics: [
      ['review-events', 'Review events', 'review-service', 'Review added'],
      ['product-view-events', 'Product view events', 'recommendation-service', 'Product viewed'],
    ],
    workers: [
      [
        'sitemap-job',
        'Sitemap job',
        'Writes the sitemap of the shop every night.',
        'TypeScript',
        ['content-service'],
        'job',
      ],
      [
        'review-moderation-function',
        'Review moderation function',
        'Checks new reviews for words that are not allowed.',
        'Python',
        ['review-service'],
        'function',
      ],
    ],
    calls: ['catalog', 'search', 'pricing', 'checkout', 'orders', 'customers'],
    listens: [],
  },
  {
    id: 'catalog',
    name: 'Catalog',
    description: 'What is for sale: products, their variants, categories and media.',
    services: [
      [
        'product-service',
        'Product service',
        'Keeps products and their variants.',
        ['Get product', 'List products', 'Update product', 'Create product'],
        'Java/Spring Boot',
      ],
      [
        'category-service',
        'Category service',
        'Keeps the tree of categories products belong to.',
        ['Get category', 'List categories'],
        'Java/Spring Boot',
      ],
      [
        'media-service',
        'Media service',
        'Keeps the photos and videos of products.',
        ['Upload media', 'Get media'],
        'Go',
      ],
      [
        'attribute-service',
        'Attribute service',
        'Keeps the attributes each category asks for.',
        ['List attributes'],
        'Java/Spring Boot',
      ],
      [
        'brand-service',
        'Brand service',
        'Keeps the brands products are sold under.',
        ['Get brand', 'List brands'],
        'Kotlin/Spring Boot',
      ],
      [
        'catalog-import-service',
        'Catalog import service',
        'Reads product files sellers upload.',
        ['Start import', 'Get import status'],
        'Python/FastAPI',
      ],
      [
        'product-validation-service',
        'Product validation service',
        'Checks that a product is complete before it goes live.',
        ['Validate product'],
        'Kotlin/Spring Boot',
      ],
    ],
    stores: [
      [
        'product-database',
        'Product database',
        'PostgreSQL',
        'product-service',
        ['products', 'variants', 'product_attributes'],
      ],
      ['category-database', 'Category database', 'PostgreSQL', 'category-service', ['categories']],
      ['media-store', 'Media store', 'S3', 'media-service', ['media_files']],
      [
        'import-database',
        'Import database',
        'PostgreSQL',
        'catalog-import-service',
        ['imports', 'import_rows'],
      ],
    ],
    topics: [
      ['product-events', 'Product events', 'product-service', 'Product changed'],
      ['category-events', 'Category events', 'category-service', 'Category changed'],
    ],
    workers: [
      [
        'catalog-export-job',
        'Catalog export job',
        'Exports the catalog for price comparison sites every night.',
        'Java',
        ['product-service', 'category-service'],
        'job',
      ],
      [
        'media-thumbnail-function',
        'Thumbnail function',
        'Makes small versions of uploaded photos.',
        'Python',
        ['media-service'],
        'function',
      ],
    ],
    calls: ['sellers'],
    listens: ['seller-events'],
  },
  {
    id: 'search',
    name: 'Search',
    description: 'Finding products by words, filters and categories.',
    services: [
      [
        'search-service',
        'Search service',
        'Finds products for words and filters.',
        ['Search products', 'Get facets'],
        'Java/Spring Boot',
      ],
      [
        'suggestion-service',
        'Suggestion service',
        'Completes what customers start to type.',
        ['Get suggestions'],
        'Go',
      ],
      [
        'ranking-service',
        'Ranking service',
        'Orders search results by relevance and sales.',
        ['Rank products'],
        'Python/FastAPI',
      ],
      [
        'indexing-service',
        'Indexing service',
        'Keeps the search index up to date with the catalog.',
        ['Reindex product'],
        'Java/Spring Boot',
      ],
      [
        'synonym-service',
        'Synonym service',
        'Keeps the words that mean the same to searchers.',
        ['List synonyms'],
        'Kotlin/Spring Boot',
      ],
    ],
    stores: [
      ['search-index', 'Search index', 'OpenSearch', 'search-service', ['product_documents']],
      [
        'suggestion-cache',
        'Suggestion cache',
        'Redis',
        'suggestion-service',
        ['suggestions'],
        'cache',
      ],
      [
        'ranking-database',
        'Ranking database',
        'PostgreSQL',
        'ranking-service',
        ['ranking_signals'],
      ],
    ],
    topics: [['search-events', 'Search events', 'search-service', 'Search made']],
    workers: [
      [
        'full-reindex-job',
        'Full reindex job',
        'Rebuilds the search index from the catalog every week.',
        'Java',
        ['indexing-service', 'product-service'],
        'job',
      ],
      [
        'ranking-training-job',
        'Ranking training job',
        "Learns the ranking again from last week's searches.",
        'Python',
        ['ranking-service'],
        'job',
      ],
    ],
    calls: ['catalog', 'pricing'],
    listens: ['product-events', 'category-events', 'price-events', 'stock-events'],
  },
  {
    id: 'pricing',
    name: 'Pricing',
    description: 'Prices, promotions, vouchers and the taxes on them.',
    services: [
      [
        'price-service',
        'Price service',
        'Gives the price of a product for a customer.',
        ['Get price', 'List prices', 'Update price'],
        'Java/Spring Boot',
      ],
      [
        'promotion-service',
        'Promotion service',
        'Applies the promotions that run at a time.',
        ['Get promotions', 'Apply promotions'],
        'Kotlin/Spring Boot',
      ],
      [
        'voucher-service',
        'Voucher service',
        'Checks and redeems vouchers.',
        ['Check voucher', 'Redeem voucher'],
        'Kotlin/Spring Boot',
      ],
      [
        'tax-service',
        'Tax service',
        'Works out the taxes on a basket.',
        ['Calculate tax'],
        'Java/Spring Boot',
      ],
      [
        'currency-service',
        'Currency service',
        'Converts prices between currencies.',
        ['Convert price'],
        'Go',
      ],
      [
        'price-rule-service',
        'Price rule service',
        'Keeps the rules sellers set for their prices.',
        ['List price rules', 'Update price rule'],
        'Kotlin/Spring Boot',
      ],
    ],
    stores: [
      [
        'price-database',
        'Price database',
        'PostgreSQL',
        'price-service',
        ['prices', 'price_history'],
      ],
      [
        'promotion-database',
        'Promotion database',
        'PostgreSQL',
        'promotion-service',
        ['promotions', 'promotion_rules'],
      ],
      [
        'voucher-database',
        'Voucher database',
        'PostgreSQL',
        'voucher-service',
        ['vouchers', 'redemptions'],
      ],
      ['price-cache', 'Price cache', 'Redis', 'price-service', ['price_entries'], 'cache'],
    ],
    topics: [['price-events', 'Price events', 'price-service', 'Price changed']],
    workers: [
      [
        'exchange-rate-job',
        'Exchange rate job',
        "Fetches the day's exchange rates every morning.",
        'Go',
        ['currency-service'],
        'job',
      ],
      [
        'promotion-scheduler-job',
        'Promotion scheduler job',
        'Starts and ends promotions on time.',
        'Kotlin',
        ['promotion-service'],
        'job',
      ],
    ],
    calls: ['catalog'],
    listens: ['product-events'],
  },
  {
    id: 'checkout',
    name: 'Checkout',
    description: 'Baskets, delivery options and placing an order.',
    services: [
      [
        'checkout-service',
        'Checkout service',
        'Turns a basket into an order once it is paid.',
        ['Start checkout', 'Place order', 'Get checkout'],
        'Java/Spring Boot',
      ],
      [
        'basket-service',
        'Basket service',
        'Keeps what customers put in their baskets.',
        ['Get basket', 'Add item', 'Remove item'],
        'Go',
      ],
      [
        'delivery-option-service',
        'Delivery option service',
        'Offers delivery options and their cost for a basket.',
        ['Get delivery options'],
        'Kotlin/Spring Boot',
      ],
      [
        'address-validation-service',
        'Address validation service',
        'Checks that a delivery address exists.',
        ['Validate address'],
        'Go',
      ],
      [
        'checkout-rules-service',
        'Checkout rules service',
        'Decides what a basket may hold, such as age-restricted goods.',
        ['Check basket'],
        'Kotlin/Spring Boot',
      ],
    ],
    stores: [
      [
        'basket-database',
        'Basket database',
        'DynamoDB',
        'basket-service',
        ['baskets', 'basket_items'],
      ],
      ['checkout-database', 'Checkout database', 'PostgreSQL', 'checkout-service', ['checkouts']],
    ],
    topics: [['checkout-events', 'Checkout events', 'checkout-service', 'Checkout abandoned']],
    workers: [
      [
        'abandoned-basket-job',
        'Abandoned basket job',
        'Finds baskets left for a day and reminds their owners.',
        'Go',
        ['basket-service'],
        'job',
      ],
      [
        'basket-cleanup-job',
        'Basket cleanup job',
        'Removes guest baskets older than a month.',
        'Go',
        ['basket-service'],
        'job',
      ],
    ],
    calls: ['pricing', 'catalog', 'payments', 'orders', 'fulfilment', 'customers', 'shipping'],
    listens: ['price-events'],
  },
  {
    id: 'orders',
    name: 'Orders',
    description: 'Orders from placement to completion, with their changes and cancellations.',
    services: [
      [
        'order-service',
        'Order service',
        'Keeps orders and their state.',
        ['Create order', 'Get order', 'List orders', 'Cancel order'],
        'Java/Spring Boot',
      ],
      [
        'order-history-service',
        'Order history service',
        'Shows customers and sellers what they ordered or sold before.',
        ['List order history'],
        'Kotlin/Spring Boot',
      ],
      [
        'invoice-service',
        'Invoice service',
        'Writes the invoices of orders.',
        ['Create invoice', 'Get invoice'],
        'Java/Spring Boot',
      ],
      [
        'return-service',
        'Return service',
        'Handles items customers send back.',
        ['Start return', 'Get return', 'Approve return'],
        'Kotlin/Spring Boot',
      ],
      [
        'order-split-service',
        'Order split service',
        'Splits an order into one part per seller and warehouse.',
        ['Split order'],
        'Java/Spring Boot',
      ],
      [
        'cancellation-service',
        'Cancellation service',
        'Decides whether an order can still be cancelled.',
        ['Check cancellation'],
        'Kotlin/Spring Boot',
      ],
    ],
    stores: [
      [
        'order-database',
        'Order database',
        'PostgreSQL',
        'order-service',
        ['orders', 'order_lines', 'order_events'],
      ],
      ['invoice-store', 'Invoice store', 'S3', 'invoice-service', ['invoice_files']],
      [
        'return-database',
        'Return database',
        'PostgreSQL',
        'return-service',
        ['returns', 'return_items'],
      ],
    ],
    topics: [
      ['order-events', 'Order events', 'order-service', 'Order placed'],
      ['return-events', 'Return events', 'return-service', 'Return approved'],
    ],
    workers: [
      [
        'invoice-archive-job',
        'Invoice archive job',
        'Moves invoices older than a year to cheaper storage.',
        'Java',
        ['invoice-service'],
        'job',
      ],
      [
        'order-timeout-function',
        'Order timeout function',
        'Cancels orders that were never paid.',
        'TypeScript',
        ['order-service'],
        'function',
      ],
    ],
    calls: ['payments', 'customers', 'catalog'],
    listens: ['payment-events', 'shipment-events'],
  },
  {
    id: 'payments',
    name: 'Payments',
    description: 'Taking payments, refunds and checking them for fraud.',
    services: [
      [
        'payment-service',
        'Payment service',
        'Takes payments by card and wallet.',
        ['Authorize payment', 'Capture payment', 'Get payment'],
        'Java/Spring Boot',
      ],
      [
        'refund-service',
        'Refund service',
        'Pays money back for returns and cancellations.',
        ['Start refund', 'Get refund'],
        'Java/Spring Boot',
      ],
      [
        'fraud-check-service',
        'Fraud check service',
        'Scores payments for the risk of fraud.',
        ['Score payment'],
        'Python/FastAPI',
      ],
      [
        'payment-method-service',
        'Payment method service',
        'Keeps the cards and wallets customers saved.',
        ['List payment methods', 'Add payment method'],
        'Kotlin/Spring Boot',
      ],
      [
        'ledger-service',
        'Ledger service',
        'Books every payment and refund.',
        ['Book entry'],
        'Java/Spring Boot',
      ],
      [
        'reconciliation-service',
        'Reconciliation service',
        "Matches the bank's statements with the ledger.",
        ['Reconcile statement'],
        'Python/FastAPI',
      ],
    ],
    stores: [
      [
        'payment-database',
        'Payment database',
        'PostgreSQL',
        'payment-service',
        ['payments', 'payment_attempts'],
      ],
      ['ledger-database', 'Ledger database', 'PostgreSQL', 'ledger-service', ['ledger_entries']],
      [
        'payment-method-vault',
        'Payment method vault',
        'PostgreSQL',
        'payment-method-service',
        ['payment_methods'],
      ],
    ],
    topics: [['payment-events', 'Payment events', 'payment-service', 'Payment captured']],
    workers: [
      [
        'settlement-job',
        'Settlement job',
        "Reads the payment provider's settlement files every night.",
        'Python',
        ['reconciliation-service'],
        'job',
      ],
      [
        'payment-retry-function',
        'Payment retry function',
        'Tries captures again that failed for a passing reason.',
        'Java',
        ['payment-service'],
        'function',
      ],
    ],
    calls: ['customers'],
    listens: ['order-events', 'return-events'],
  },
  {
    id: 'fulfilment',
    name: 'Fulfilment',
    description: 'Stock, warehouses, picking and packing orders.',
    services: [
      [
        'stock-service',
        'Stock service',
        'Keeps how much of each product the warehouses hold.',
        ['Get stock', 'Reserve stock', 'Release stock'],
        'Java/Spring Boot',
      ],
      [
        'fulfilment-planner',
        'Fulfilment planner',
        'Decides which warehouse ships which order line.',
        ['Plan fulfilment'],
        'Kotlin/Spring Boot',
      ],
      [
        'warehouse-service',
        'Warehouse service',
        'Runs picking and packing in the warehouses.',
        ['Create pick list', 'Confirm packed'],
        'Java/Spring Boot',
      ],
      [
        'inbound-service',
        'Inbound service',
        'Receives goods sellers send to the warehouses.',
        ['Announce delivery', 'Confirm receipt'],
        'Kotlin/Spring Boot',
      ],
      [
        'slotting-service',
        'Slotting service',
        'Decides where in a warehouse each product is kept.',
        ['Get slot'],
        'Python/FastAPI',
      ],
      [
        'packaging-service',
        'Packaging service',
        'Chooses the box for each parcel.',
        ['Choose box'],
        'Go',
      ],
    ],
    stores: [
      [
        'stock-database',
        'Stock database',
        'PostgreSQL',
        'stock-service',
        ['stock_levels', 'reservations'],
      ],
      [
        'warehouse-database',
        'Warehouse database',
        'Oracle',
        'warehouse-service',
        ['pick_lists', 'parcels'],
      ],
      ['inbound-database', 'Inbound database', 'PostgreSQL', 'inbound-service', ['deliveries']],
    ],
    topics: [
      ['stock-events', 'Stock events', 'stock-service', 'Stock changed'],
      ['fulfilment-events', 'Fulfilment events', 'warehouse-service', 'Parcel packed'],
    ],
    workers: [
      [
        'stock-count-job',
        'Stock count job',
        'Compares counted stock with the books every week.',
        'Java',
        ['stock-service'],
        'job',
      ],
      [
        'replenishment-job',
        'Replenishment job',
        'Asks sellers for more stock where it runs low.',
        'Kotlin',
        ['stock-service', 'inbound-service'],
        'job',
      ],
    ],
    calls: ['catalog', 'shipping', 'orders'],
    listens: ['order-events'],
  },
  {
    id: 'shipping',
    name: 'Shipping',
    description: 'Sending parcels with carriers and following them to the door.',
    services: [
      [
        'shipment-service',
        'Shipment service',
        'Books parcels with carriers.',
        ['Book shipment', 'Get shipment'],
        'Kotlin/Spring Boot',
      ],
      [
        'tracking-service',
        'Tracking service',
        'Follows parcels on their way.',
        ['Get tracking'],
        'Go',
      ],
      [
        'carrier-selection-service',
        'Carrier selection service',
        'Picks the carrier for each parcel.',
        ['Select carrier'],
        'Python/FastAPI',
      ],
      [
        'label-service',
        'Label service',
        'Prints the shipping labels of parcels.',
        ['Create label'],
        'Go',
      ],
      [
        'delivery-promise-service',
        'Delivery promise service',
        'Works out when an order can arrive.',
        ['Get delivery promise'],
        'Kotlin/Spring Boot',
      ],
    ],
    stores: [
      [
        'shipment-database',
        'Shipment database',
        'PostgreSQL',
        'shipment-service',
        ['shipments', 'tracking_events'],
      ],
      [
        'carrier-rate-database',
        'Carrier rate database',
        'PostgreSQL',
        'carrier-selection-service',
        ['carrier_rates'],
      ],
    ],
    topics: [['shipment-events', 'Shipment events', 'tracking-service', 'Parcel delivered']],
    workers: [
      [
        'tracking-poll-job',
        'Tracking poll job',
        'Asks carriers for news about parcels every hour.',
        'Go',
        ['tracking-service'],
        'job',
      ],
      [
        'carrier-invoice-job',
        'Carrier invoice job',
        "Checks carriers' invoices against booked parcels.",
        'Python',
        ['shipment-service'],
        'job',
      ],
    ],
    calls: ['customers'],
    listens: ['fulfilment-events'],
  },
  {
    id: 'customers',
    name: 'Customers',
    description: 'Customer accounts, addresses, sign-in and the messages customers get.',
    services: [
      [
        'account-service',
        'Account service',
        'Keeps customer accounts and their settings.',
        ['Get account', 'Create account', 'Update account'],
        'Java/Spring Boot',
      ],
      [
        'identity-service',
        'Identity service',
        'Signs customers in and checks their tokens.',
        ['Sign in', 'Check token'],
        'Go',
      ],
      [
        'address-book-service',
        'Address book service',
        'Keeps the addresses customers deliver to.',
        ['List addresses', 'Add address'],
        'Kotlin/Spring Boot',
      ],
      [
        'notification-service',
        'Notification service',
        'Sends customers emails, texts and push messages.',
        ['Send notification'],
        'TypeScript/NestJS',
      ],
      [
        'consent-service',
        'Consent service',
        'Keeps what customers agreed to receive.',
        ['Get consents', 'Update consents'],
        'Kotlin/Spring Boot',
      ],
      [
        'loyalty-service',
        'Loyalty service',
        'Keeps the points customers collect.',
        ['Get points', 'Add points'],
        'Java/Spring Boot',
      ],
    ],
    stores: [
      [
        'account-database',
        'Account database',
        'PostgreSQL',
        'account-service',
        ['accounts', 'preferences'],
      ],
      [
        'identity-database',
        'Identity database',
        'PostgreSQL',
        'identity-service',
        ['credentials', 'refresh_tokens'],
      ],
      [
        'notification-database',
        'Notification database',
        'MongoDB',
        'notification-service',
        ['notifications', 'templates'],
      ],
      [
        'loyalty-database',
        'Loyalty database',
        'PostgreSQL',
        'loyalty-service',
        ['point_balances', 'point_entries'],
      ],
    ],
    topics: [['account-events', 'Account events', 'account-service', 'Account created']],
    workers: [
      [
        'account-deletion-job',
        'Account deletion job',
        'Deletes accounts a month after their owners asked.',
        'Java',
        ['account-service'],
        'job',
      ],
      [
        'newsletter-function',
        'Newsletter function',
        'Sends the weekly newsletter to those who want it.',
        'TypeScript',
        ['notification-service', 'consent-service'],
        'function',
      ],
    ],
    calls: [],
    listens: ['order-events', 'shipment-events', 'payment-events', 'return-events'],
  },
  {
    id: 'sellers',
    name: 'Sellers',
    description:
      'The sellers who sell on the marketplace: their shops, products, payouts and reports.',
    clients: [
      [
        'seller-portal',
        'Seller portal',
        'web-client',
        'Lets sellers run their shops in the browser.',
        'TypeScript/React',
      ],
    ],
    services: [
      [
        'seller-service',
        'Seller service',
        'Keeps sellers and their shops.',
        ['Get seller', 'Register seller', 'Update seller'],
        'Java/Spring Boot',
      ],
      [
        'listing-service',
        'Listing service',
        'Lets sellers put products up for sale.',
        ['Create listing', 'Get listing', 'Update listing'],
        'Kotlin/Spring Boot',
      ],
      [
        'payout-service',
        'Payout service',
        'Pays sellers what they earned.',
        ['Schedule payout', 'Get payout'],
        'Java/Spring Boot',
      ],
      [
        'seller-report-service',
        'Seller report service',
        'Shows sellers their sales and stock.',
        ['Get sales report'],
        'Python/FastAPI',
      ],
      [
        'seller-onboarding-service',
        'Seller onboarding service',
        'Checks new sellers before they may sell.',
        ['Start onboarding', 'Approve seller'],
        'Kotlin/Spring Boot',
      ],
      [
        'commission-service',
        'Commission service',
        "Works out the marketplace's commission on each sale.",
        ['Calculate commission'],
        'Java/Spring Boot',
      ],
    ],
    stores: [
      ['seller-database', 'Seller database', 'PostgreSQL', 'seller-service', ['sellers', 'shops']],
      ['listing-database', 'Listing database', 'PostgreSQL', 'listing-service', ['listings']],
      [
        'payout-database',
        'Payout database',
        'PostgreSQL',
        'payout-service',
        ['payouts', 'payout_lines'],
      ],
    ],
    topics: [['seller-events', 'Seller events', 'listing-service', 'Listing published']],
    workers: [
      [
        'payout-job',
        'Payout job',
        'Pays sellers once a week.',
        'Java',
        ['payout-service', 'commission-service'],
        'job',
      ],
      [
        'seller-report-job',
        'Seller report job',
        "Prepares the sellers' monthly reports.",
        'Python',
        ['seller-report-service'],
        'job',
      ],
    ],
    calls: ['catalog', 'pricing', 'orders', 'fulfilment'],
    listens: ['order-events', 'payment-events'],
  },
  {
    id: 'customer-care',
    name: 'Customer care',
    description: 'Helping customers who write, chat or call: tickets, chats and the help center.',
    clients: [
      [
        'agent-desk',
        'Agent desk',
        'web-client',
        'Lets support agents answer tickets and chats.',
        'TypeScript/React',
      ],
    ],
    services: [
      [
        'ticket-service',
        'Ticket service',
        'Keeps the questions customers send and their answers.',
        ['Create ticket', 'Get ticket', 'Close ticket'],
        'Kotlin/Spring Boot',
      ],
      [
        'chat-service',
        'Chat service',
        'Runs the live chats between customers and agents.',
        ['Start chat', 'Send chat message'],
        'TypeScript/NestJS',
      ],
      [
        'help-center-service',
        'Help center service',
        'Serves the articles of the help center.',
        ['Search articles', 'Get article'],
        'Go',
      ],
      [
        'case-routing-service',
        'Case routing service',
        'Gives each ticket to the right team of agents.',
        ['Route case'],
        'Python/FastAPI',
      ],
      [
        'survey-service',
        'Survey service',
        'Asks customers how their question was handled.',
        ['Send survey', 'Record answer'],
        'Kotlin/Spring Boot',
      ],
      [
        'agent-service',
        'Agent service',
        'Keeps the agents, their teams and their shifts.',
        ['List agents', 'Update shift'],
        'Java/Spring Boot',
      ],
    ],
    stores: [
      [
        'ticket-database',
        'Ticket database',
        'PostgreSQL',
        'ticket-service',
        ['tickets', 'ticket_messages'],
      ],
      ['chat-history-store', 'Chat history store', 'MongoDB', 'chat-service', ['chats']],
      ['help-center-index', 'Help center index', 'OpenSearch', 'help-center-service', ['articles']],
    ],
    topics: [['ticket-events', 'Ticket events', 'ticket-service', 'Ticket closed']],
    workers: [
      [
        'sla-monitor-job',
        'Service level monitor',
        'Warns team leads about tickets waiting too long.',
        'Kotlin',
        ['ticket-service', 'agent-service'],
        'job',
      ],
      [
        'survey-function',
        'Survey function',
        'Sends a survey a day after a ticket is closed.',
        'TypeScript',
        ['survey-service'],
        'function',
      ],
    ],
    calls: ['orders', 'customers', 'payments', 'shipping'],
    listens: ['return-events', 'shipment-events'],
  },
];

/** Systems run by others, outside every domain, and the domain services that call them. */
const OUTSIDE: [id: string, name: string, purpose: string, callers: [string, string][]][] = [
  [
    'card-network',
    'Card network',
    'Authorizes and settles card payments.',
    [
      ['payment-service', 'Authorize card payment'],
      ['payment-service', 'Capture card payment'],
      ['refund-service', 'Refund card payment'],
    ],
  ],
  [
    'fraud-data-provider',
    'Fraud data provider',
    'Tells how risky a device or address is.',
    [['fraud-check-service', 'Look up risk signals']],
  ],
  [
    'bank',
    'Bank',
    "Holds the marketplace's accounts and pays sellers.",
    [
      ['payout-service', 'Send payout'],
      ['reconciliation-service', 'Fetch statement'],
    ],
  ],
  [
    'parcel-carrier',
    'Parcel carrier',
    'Delivers parcels to customers.',
    [
      ['shipment-service', 'Book carrier pickup'],
      ['tracking-service', 'Fetch tracking events'],
      ['label-service', 'Fetch label'],
    ],
  ],
  [
    'freight-carrier',
    'Freight carrier',
    'Delivers large items on pallets.',
    [['shipment-service', 'Book freight']],
  ],
  [
    'email-provider',
    'Email provider',
    "Sends emails on the marketplace's behalf.",
    [['notification-service', 'Send email']],
  ],
  [
    'sms-provider',
    'Text message provider',
    'Sends text messages to phones.',
    [['notification-service', 'Send text message']],
  ],
  [
    'address-directory',
    'Address directory',
    'Knows every postal address in the country.',
    [['address-validation-service', 'Look up address']],
  ],
  [
    'tax-rate-provider',
    'Tax rate provider',
    'Publishes the tax rates of each region.',
    [['tax-service', 'Fetch tax rates']],
  ],
  [
    'exchange-rate-provider',
    'Exchange rate provider',
    "Publishes the day's exchange rates.",
    [['exchange-rate-job', 'Fetch exchange rates']],
  ],
  [
    'content-delivery-network',
    'Content delivery network',
    'Serves images and pages close to customers.',
    [
      ['image-service', 'Purge cached image'],
      ['content-service', 'Purge cached page'],
    ],
  ],
  [
    'map-provider',
    'Map provider',
    'Tells how long a drive takes between two places.',
    [['delivery-promise-service', 'Get travel time']],
  ],
  [
    'analytics-vendor',
    'Analytics vendor',
    'Counts visits and sales for the marketing team.',
    [
      ['storefront-api', 'Send page view'],
      ['order-service', 'Send sale'],
    ],
  ],
];

/**
 * Parts of the marketplace that are not, or no longer, quite its architecture: a job being
 * replaced, and a vendor that only counts visits for marketing. A viewer leaves the peripheral
 * and the retired off the map of the system unless asked.
 */
const MARKS: Readonly<
  Record<string, Pick<Component, 'lifecycle' | 'peripheral' | 'exceptEnvironmentIds'>>
> = {
  'tracking-poll-job': { lifecycle: 'deprecated' },
  // Staging counts no visits for marketing.
  'analytics-vendor': { peripheral: true, exceptEnvironmentIds: ['staging'] },
};

/** The marketplace model as the YAML file the viewer offers, with a note on where it comes from. */
export function marketplaceText(): string {
  return (
    '# Generated by "npm run generate:marketplace" from packages/generator/src/marketplace.ts. Do not edit; edit the generator instead.\n' +
    stringify(toOecm(marketplaceDataset()), { lineWidth: 0, aliasDuplicateObjects: false })
  );
}

/** Builds the marketplace in the shape of DomainMap's view model; the same every time. */
export function marketplaceDataset(): Dataset {
  const random = seeded(20261020);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)] as T;

  const components: Component[] = [];
  const operationsOf = new Map<string, string[]>();
  const add = (component: Component) => {
    components.push({ ...component, ...MARKS[component.id] });
  };
  const sourceOf = (domainId: string) => `${domainId}-repository-source`;

  for (const domain of DOMAINS) {
    for (const [id, name, kind, purpose, tech] of domain.clients ?? [])
      add({
        id,
        name,
        kind,
        purpose,
        domainId: domain.id,
        technology: technology(tech),
        coverage: 'covered',
        sourceIds: [sourceOf(domain.id)],
        repositoryIds: [`${domain.id}-repository`],
      });
    for (const [id, name, purpose, operations, tech] of domain.services) {
      add({
        id,
        name,
        kind: 'service',
        purpose,
        domainId: domain.id,
        technology: technology(tech),
        coverage: 'covered',
        sourceIds: [sourceOf(domain.id)],
        repositoryIds: [`${domain.id}-repository`],
      });
      operationsOf.set(id, operations);
    }
    for (const [id, name, engine, , , kind] of domain.stores)
      add({
        id,
        name,
        kind: kind ?? 'data-store',
        purpose: `Keeps the data of the ${domain.name.toLowerCase()} domain.`,
        domainId: domain.id,
        technology: { product: engine },
        coverage: 'partial',
      });
    for (const [id, name, , event] of domain.topics)
      add({
        id,
        name,
        kind: 'channel',
        purpose: `Carries "${event}" to whoever listens.`,
        domainId: domain.id,
        technology: { product: 'Apache Kafka' },
        parentId: 'event-bus',
        coverage: 'partial',
      });
    for (const [id, name, purpose, tech, , kind] of domain.workers)
      add({
        id,
        name,
        kind,
        purpose,
        domainId: domain.id,
        technology: technology(tech, kind === 'function' ? 'AWS Lambda' : undefined),
        coverage: 'covered',
        sourceIds: [sourceOf(domain.id)],
        repositoryIds: [`${domain.id}-repository`],
      });
    // What every domain has besides: a console for its staff with the API behind it and an audit
    // log, built and released together as its back office; a topic for messages that could not
    // be handled, and a job that counts what happened.
    const lower = domain.name.toLowerCase();
    const extras = extrasOf(domain);
    add({
      id: extras.console,
      name: `${domain.name} admin`,
      kind: 'web-client',
      purpose: `Lets staff look after the ${lower} domain.`,
      domainId: domain.id,
      systemId: extras.backOffice,
      technology: technology('TypeScript/React'),
      coverage: 'covered',
      sourceIds: [sourceOf(domain.id)],
      repositoryIds: [`${domain.id}-repository`],
    });
    add({
      id: extras.api,
      name: `${domain.name} back-office API`,
      kind: 'service',
      purpose: `Serves the ${lower} admin.`,
      domainId: domain.id,
      systemId: extras.backOffice,
      technology: technology('Kotlin/Spring Boot'),
      coverage: 'covered',
      sourceIds: [sourceOf(domain.id)],
      repositoryIds: [`${domain.id}-repository`],
    });
    operationsOf.set(extras.api, [`Search ${lower} records`, `Update ${lower} record`]);
    add({
      id: extras.audit,
      name: `${domain.name} audit log`,
      kind: 'data-store',
      purpose: `Keeps who changed what in the ${lower} domain.`,
      domainId: domain.id,
      systemId: extras.backOffice,
      technology: { product: 'PostgreSQL' },
      coverage: 'partial',
    });
    // A domain that hears no events has no messages to park.
    if (domain.listens.length > 0)
      add({
        id: extras.deadLetters,
        name: `${domain.name} dead letters`,
        kind: 'channel',
        purpose: `Holds the messages the ${lower} domain could not handle.`,
        domainId: domain.id,
        technology: { product: 'Apache Kafka' },
        parentId: 'event-bus',
        coverage: 'partial',
      });
    add({
      id: extras.metrics,
      name: `${domain.name} metrics job`,
      kind: 'job',
      purpose: `Counts what happened in the ${lower} domain every hour.`,
      domainId: domain.id,
      // It watches the domain rather than taking part in it.
      peripheral: true,
      technology: technology('Python'),
      coverage: 'covered',
      sourceIds: [sourceOf(domain.id)],
      repositoryIds: [`${domain.id}-repository`],
    });
  }
  // The storefront's gateway, in front of the shop and the apps.
  add({
    id: 'storefront-gateway',
    name: 'Storefront gateway',
    kind: 'gateway',
    purpose: 'Routes the calls of the shop and the apps to the services.',
    domainId: 'storefront',
    technology: { product: 'Amazon API Gateway' },
    coverage: 'partial',
  });
  add({
    id: 'event-bus',
    name: 'Event bus',
    kind: 'broker',
    purpose: 'Carries the events every domain publishes.',
    technology: { product: 'Apache Kafka' },
    coverage: 'partial',
  });
  for (const [id, name, purpose] of OUTSIDE)
    add({ id, name, kind: 'external-system', purpose, coverage: 'partial' });
  add({
    id: 'legacy-erp',
    name: 'Legacy ERP',
    kind: 'unknown',
    purpose: 'Takes a nightly export of invoices; who runs it is not known.',
    coverage: 'uncovered',
    coverageNote:
      'Seen only as a file drop in the invoice archive job; nobody has identified it yet.',
  });
  // The shop of the first years, shut down when the storefront moved to services of its own.
  add({
    id: 'classic-shop',
    name: 'Classic shop',
    kind: 'service',
    purpose: 'Sold the products of the first sellers before the storefront took over.',
    domainId: 'storefront',
    technology: technology('PHP'),
    lifecycle: 'retired',
    coverage: 'covered',
    coverageNote: 'Mapped from its repository after it was shut down.',
  });

  // Interactions, each once by its source, target and name.
  const interactions: Interaction[] = [];
  const seen = new Set<string>();
  const interact = (
    sourceId: string,
    targetId: string,
    name: string,
    protocol: string,
    pattern: Interaction['pattern'],
    extra: Partial<Interaction> = {},
  ): string => {
    const id = `${sourceId}-${slug(name)}-${targetId}`.slice(0, 100).replace(/-+$/, '');
    if (!seen.has(id)) {
      seen.add(id);
      interactions.push({ id, sourceId, targetId, name, protocol, pattern, ...extra });
    }
    return id;
  };
  const call = (sourceId: string, targetId: string, operation?: string) =>
    interact(
      sourceId,
      targetId,
      operation ?? pick(operationsOf.get(targetId) ?? ['Call']),
      'http',
      'request-response',
    );

  const storeTables = new Map<string, string[]>();
  for (const domain of DOMAINS) {
    const services = domain.services.map(([id]) => id);
    // Inside a domain: services call one or two others, own their stores and publish events.
    for (const id of services) {
      const others = services.filter((other) => other !== id);
      const count = 1 + Math.floor(random() * 2);
      for (let index = 0; index < count; index++) call(id, pick(others));
    }
    for (const [id, , engine, owner, tables, kind] of domain.stores) {
      storeTables.set(id, tables);
      const protocol =
        kind === 'cache'
          ? 'redis'
          : engine === 'S3'
            ? 'file'
            : engine === 'PostgreSQL' || engine === 'Oracle'
              ? 'sql'
              : engine.toLowerCase();
      for (const table of tables) {
        interact(owner, id, `Read ${words(table)}`, protocol, 'request-response', {
          dataAccess: [{ entityId: `${id}-${slug(table)}`, mode: 'read' }],
        });
        interact(owner, id, `Write ${words(table)}`, protocol, 'request-response', {
          dataAccess: [{ entityId: `${id}-${slug(table)}`, mode: 'write' }],
        });
      }
    }
    for (const [id, , producer, event] of domain.topics)
      interact(producer, id, `Publish ${event.toLowerCase()}`, 'kafka', 'publish-subscribe');
    for (const [id, , , , uses] of domain.workers) for (const used of uses) call(id, used);
    const extras = extrasOf(domain);
    for (const operation of operationsOf.get(extras.api) ?? [])
      call(extras.console, extras.api, operation);
    for (const service of services.slice(0, 2)) call(extras.api, service);
    interact(extras.api, extras.audit, 'Write audit entries', 'sql', 'request-response', {
      dataAccess: [{ entityId: `${extras.audit}-audit-entries`, mode: 'write' }],
    });
    const [mainStore] = domain.stores;
    if (mainStore)
      for (const table of mainStore[4])
        interact(extras.metrics, mainStore[0], `Read ${words(table)}`, 'sql', 'request-response', {
          dataAccess: [{ entityId: `${mainStore[0]}-${slug(table)}`, mode: 'read' }],
        });
    // The clients call the gateway, which passes their calls on.
    for (const [id] of domain.clients ?? []) {
      const gateway = domain.id === 'storefront' ? 'storefront-gateway' : (services[0] ?? '');
      for (const operation of operationsOf.get('storefront-api') ?? []) {
        if (domain.id === 'storefront') {
          interact(id, gateway, operation, 'http', 'request-response');
          call('storefront-gateway', 'storefront-api', operation);
        }
      }
      if (domain.id !== 'storefront') for (const service of services.slice(0, 4)) call(id, service);
    }
  }
  // Between domains: public APIs called from the domains that depend on them, and events heard.
  for (const domain of DOMAINS) {
    const sources = [...domain.services.map(([id]) => id), ...domain.workers.map(([id]) => id)];
    for (const target of domain.calls) {
      const apis = (DOMAINS.find((item) => item.id === target)?.services ?? [])
        .slice(0, 3)
        .map(([id]) => id);
      const count = 3 + Math.floor(random() * 4);
      for (let index = 0; index < count; index++) call(pick(sources), pick(apis));
    }
    for (const topic of domain.listens) {
      const event =
        DOMAINS.flatMap((item) => item.topics).find(([id]) => id === topic)?.[3] ?? 'Event';
      const listeners = 1 + Math.floor(random() * 2);
      for (let index = 0; index < listeners; index++) {
        const listener = pick(domain.services.map(([id]) => id));
        interact(topic, listener, `Receive ${event.toLowerCase()}`, 'kafka', 'publish-subscribe');
        interact(
          listener,
          extrasOf(domain).deadLetters,
          'Park failed message',
          'kafka',
          'publish-subscribe',
        );
      }
    }
  }
  for (const [id, , , callers] of OUTSIDE)
    for (const [caller, name] of callers)
      interact(caller, id, name, 'http', 'request-response', {
        ...(MARKS[id]?.exceptEnvironmentIds
          ? { exceptEnvironmentIds: MARKS[id]?.exceptEnvironmentIds }
          : {}),
      });
  interact('invoice-archive-job', 'legacy-erp', 'Drop invoice export', 'sftp', 'one-way');
  interact('classic-shop', 'product-service', 'Read products', 'http', 'request-response');

  // The steps of the flows, named so that they read as a story.
  const flows = marketplaceFlows(interact, call);

  // Contracts: an OpenAPI document for most services and every back office, with every call they
  // receive as an operation. A few services stay without one: their repositories were not read,
  // and they are known from the calls made to them.
  const documents: Document[] = [];
  const services = [
    ...DOMAINS.flatMap((domain) => domain.services.map(([id, name]) => ({ id, name }))),
    ...DOMAINS.map((domain) => ({
      id: extrasOf(domain).api,
      name: `${domain.name} back-office API`,
    })),
  ];
  services.forEach((service, index) => {
    if (index % 6 === 5 && !service.id.endsWith('-back-office-api')) {
      const component = components.find((item) => item.id === service.id);
      if (component) {
        component.coverage = 'partial';
        component.coverageNote = 'Known from the calls made to it; its repository was not read.';
      }
      return;
    }
    const incoming = interactions.filter(
      (item) => item.targetId === service.id && item.pattern === 'request-response',
    );
    if (incoming.length === 0) return;
    const documentId = `${service.id}-api`;
    const operations = [...new Set(incoming.map((item) => item.name ?? item.id))];
    for (const item of incoming)
      item.targets = [{ documentId, operationId: camel(item.name ?? item.id) }];
    const component = components.find((item) => item.id === service.id);
    if (component) component.documentation = [{ documentId }];
    documents.push(openApi(documentId, service.name, operations));
  });

  const dataStores: DataStore[] = DOMAINS.flatMap((domain) =>
    [
      ...domain.stores,
      [extrasOf(domain).audit, '', 'PostgreSQL', '', ['audit_entries']] as StoreSpec,
    ].map(([id, , engine, , tables]) => ({
      id: `${id}-structure`,
      componentId: id,
      engine: engine.toLowerCase(),
      entities: tables.map((table) => ({
        id: `${id}-${slug(table)}`,
        name: table,
        kind: engine === 'S3' ? 'bucket' : engine === 'Redis' ? 'key-space' : 'table',
        description: `The ${words(table)} of the ${words(id)}.`,
      })),
    })),
  );

  const { resources, deployments } = marketplaceDeployments(components);

  return {
    dataset: {
      id: 'marketplace-demo',
      name: 'Online marketplace (demo)',
      description:
        'A fictional online marketplace where many sellers sell to customers on the web and in mobile apps. Eleven domains, from the storefront and the catalog to payments, fulfilment and shipping, talk over APIs and an event bus; most of it runs in one cloud account, the warehouses on premises. Large enough to show how the viewer copes with a couple of hundred components.',
      revision: '2026-10-20',
      generator: { name: 'domain-map marketplace generator' },
    },
    glossary: (
      [
        [
          'seller',
          'Seller',
          'A business that sells its products on the marketplace.',
          ['seller-service'],
          ['Sellers'],
          'common',
          'basic',
        ],
        [
          'listing',
          'Listing',
          "A seller's offer of a product: price, stock and delivery.",
          ['listing-service'],
          ['Catalog', 'Sellers'],
          'industry',
          'basic',
        ],
        [
          'sku',
          'SKU',
          'The code of one variant of a product, such as a size and colour.',
          ['product-service'],
          ['Catalog'],
          'industry',
          'intermediate',
        ],
        [
          'basket',
          'Basket',
          'What a customer means to buy, before checkout.',
          ['basket-service'],
          ['Checkout'],
          'common',
          'basic',
        ],
        [
          'order',
          'Order',
          'A paid basket; split into one part per seller and warehouse.',
          ['order-service'],
          ['Orders'],
          'common',
          'basic',
        ],
        [
          'parcel',
          'Parcel',
          'One box that leaves a warehouse with a carrier.',
          ['shipment-service'],
          ['Shipping'],
          'common',
          'basic',
        ],
        [
          'payout',
          'Payout',
          'Money the marketplace pays a seller for their sales.',
          ['payout-service'],
          ['Payments', 'Sellers'],
          'industry',
          'intermediate',
        ],
        [
          'commission',
          'Commission',
          "The marketplace's share of each sale.",
          ['commission-service'],
          ['Payments', 'Sellers'],
          'industry',
          'intermediate',
        ],
        [
          'split-shipment',
          'Split shipment',
          'One order sent as several parcels, from different warehouses or sellers.',
          ['shipment-service', 'order-service'],
          ['Orders', 'Shipping'],
          'industry',
          'advanced',
        ],
        [
          'pick-wave',
          'Pick wave',
          'The team name for a batch of orders that warehouse staff pick together in one round.',
          ['fulfilment-planner'],
          ['Fulfilment'],
          'company',
          'intermediate',
        ],
      ] as const
    ).map(([id, term, definition, related, topics, scope, level]) => ({
      id: `term-${id}`,
      term,
      definition,
      relatedIds: [...related],
      topics: [...topics],
      scope,
      level,
    })),
    domains: DOMAINS.map(({ id, name, description }) => ({ id, name, description })),
    environments: [
      { id: 'production', name: 'Production', kind: 'production' },
      { id: 'staging', name: 'Staging', kind: 'staging' },
    ],
    repositories: DOMAINS.map((domain) => ({
      id: `${domain.id}-repository`,
      name: `${domain.id}-platform`,
      url: `https://git.example.com/marketplace/${domain.id}-platform`,
    })),
    systems: DOMAINS.map((domain) => ({
      id: extrasOf(domain).backOffice,
      name: `${domain.name} back office`,
      purpose: `Lets staff look after the ${domain.name.toLowerCase()} domain and records what they change.`,
      domainId: domain.id,
      repositoryIds: [`${domain.id}-repository`],
    })),
    components,
    deploymentResources: resources,
    deployments,
    interactions,
    flows,
    dataStores,
    documents,
    sources: DOMAINS.map((domain, index) => ({
      id: sourceOf(domain.id),
      kind: 'repository',
      repositoryId: `${domain.id}-repository`,
      commit: (0x2a00000 + index * 104729).toString(16).slice(-7),
      capturedAt: '2026-10-20',
    })),
  };
}

type Interact = (
  sourceId: string,
  targetId: string,
  name: string,
  protocol: string,
  pattern: Interaction['pattern'],
) => string;
type Call = (sourceId: string, targetId: string, operation?: string) => string;

/** Four flows: placing an order, shipping it, a seller listing a product, and a search. */
function marketplaceFlows(interact: Interact, call: Call): Flow[] {
  const step = (id: string, interactionId: string, description: string): Step => ({
    type: 'interaction',
    id,
    interactionId,
    description,
  });
  const action = (id: string, componentId: string, description: string): Step => ({
    type: 'action',
    id,
    componentId,
    description,
  });
  const hear = (topic: string, listener: string, event: string) =>
    interact(topic, listener, `Receive ${event.toLowerCase()}`, 'kafka', 'publish-subscribe');
  const publish = (producer: string, topic: string, event: string) =>
    interact(producer, topic, `Publish ${event.toLowerCase()}`, 'kafka', 'publish-subscribe');

  const placeOrder: Flow = {
    id: 'place-order',
    name: 'Place an order',
    trigger: 'A customer places the order in their basket.',
    phases: [
      {
        id: 'browse',
        name: 'Browse',
        description: 'The customer looks at a product and its price.',
        startStepId: 'open-product-page',
      },
      {
        id: 'basket',
        name: 'Basket and checkout',
        description: 'The product goes into the basket, and the customer checks out.',
        startStepId: 'add-to-basket',
      },
      {
        id: 'payment',
        name: 'Payment',
        description: 'Stock is held and the card is authorized.',
        startStepId: 'reserve-stock',
      },
      {
        id: 'confirmation',
        name: 'Confirmation',
        description: 'The order is created and everyone who needs it hears about it.',
        startStepId: 'create-order',
      },
    ],
    steps: [
      step(
        'open-product-page',
        interact('web-shop', 'storefront-gateway', 'Get product page', 'http', 'request-response'),
        'The customer opens a product.',
      ),
      step(
        'compose-product-page',
        call('storefront-gateway', 'storefront-api', 'Get product page'),
        'The gateway asks the storefront API for the page.',
      ),
      step(
        'get-product',
        call('storefront-api', 'product-service', 'Get product'),
        'The page shows the product and its variants.',
      ),
      step(
        'get-price',
        call('storefront-api', 'price-service', 'Get price'),
        "The page shows the customer's price.",
      ),
      step(
        'add-to-basket',
        call('storefront-api', 'basket-service', 'Add item'),
        'The customer puts the product in the basket.',
      ),
      step(
        'start-checkout',
        call('storefront-api', 'checkout-service', 'Start checkout'),
        'The customer checks out.',
      ),
      step(
        'get-delivery-options',
        call('checkout-service', 'delivery-option-service', 'Get delivery options'),
        'The customer chooses how the order is delivered.',
      ),
      step(
        'calculate-tax',
        call('checkout-service', 'tax-service', 'Calculate tax'),
        'Taxes are added to the total.',
      ),
      step(
        'reserve-stock',
        call('checkout-service', 'stock-service', 'Reserve stock'),
        'The stock is held for the order.',
      ),
      step(
        'authorize-payment',
        call('checkout-service', 'payment-service', 'Authorize payment'),
        'The checkout asks for the payment.',
      ),
      step(
        'authorize-card',
        interact(
          'payment-service',
          'card-network',
          'Authorize card payment',
          'http',
          'request-response',
        ),
        'The card network authorizes the card.',
      ),
      {
        type: 'choice',
        id: 'card-decision',
        branches: [
          {
            condition: 'The card is declined',
            steps: [
              step(
                'release-stock',
                call('checkout-service', 'stock-service', 'Release stock'),
                'The held stock goes back on sale.',
              ),
              action(
                'ask-for-another-card',
                'checkout-service',
                'Asks the customer for another way to pay.',
              ),
              { type: 'end', id: 'payment-declined', outcome: 'failure' },
            ],
          },
          {
            condition: 'The card is authorized',
            steps: [
              step(
                'create-order',
                call('checkout-service', 'order-service', 'Create order'),
                'The order is created.',
              ),
              step(
                'announce-order',
                publish('order-service', 'order-events', 'Order placed'),
                'The order service announces the order.',
              ),
              step(
                'plan-fulfilment',
                hear('order-events', 'fulfilment-planner', 'Order placed'),
                'Fulfilment hears of the order and plans it.',
              ),
              step(
                'confirm-to-customer',
                hear('order-events', 'notification-service', 'Order placed'),
                'Notifications hear of the order.',
              ),
              step(
                'send-confirmation',
                interact(
                  'notification-service',
                  'email-provider',
                  'Send email',
                  'http',
                  'request-response',
                ),
                'The customer gets a confirmation by email.',
              ),
              { type: 'end', id: 'order-placed', outcome: 'success' },
            ],
          },
        ],
      },
    ],
  };

  const shipOrder: Flow = {
    id: 'ship-order',
    name: 'Ship an order',
    trigger: 'Fulfilment has planned an order.',
    phases: [
      {
        id: 'pick-and-pack',
        name: 'Pick and pack',
        description: 'The warehouse picks the items and packs the parcel.',
        startStepId: 'create-pick-list',
      },
      {
        id: 'hand-over',
        name: 'Hand over',
        description: 'A carrier is chosen and booked.',
        startStepId: 'select-carrier',
      },
      {
        id: 'track',
        name: 'Track',
        description: 'The parcel is followed until it is delivered.',
        startStepId: 'poll-tracking',
      },
    ],
    steps: [
      step(
        'create-pick-list',
        call('fulfilment-planner', 'warehouse-service', 'Create pick list'),
        'The planner sends the order lines to the warehouse.',
      ),
      step(
        'find-slot',
        call('warehouse-service', 'slotting-service', 'Get slot'),
        'The warehouse finds where each item is kept.',
      ),
      step(
        'choose-box',
        call('warehouse-service', 'packaging-service', 'Choose box'),
        'The right box is chosen.',
      ),
      action('pack-parcel', 'warehouse-service', 'Records the parcel as packed.'),
      step(
        'announce-packed',
        publish('warehouse-service', 'fulfilment-events', 'Parcel packed'),
        'The warehouse announces the parcel.',
      ),
      step(
        'hear-packed',
        hear('fulfilment-events', 'shipment-service', 'Parcel packed'),
        'Shipping hears of the parcel.',
      ),
      step(
        'select-carrier',
        call('shipment-service', 'carrier-selection-service', 'Select carrier'),
        'The carrier is chosen by size and destination.',
      ),
      step(
        'book-pickup',
        interact(
          'shipment-service',
          'parcel-carrier',
          'Book carrier pickup',
          'http',
          'request-response',
        ),
        'The carrier is booked to collect the parcel.',
      ),
      step(
        'create-label',
        call('shipment-service', 'label-service', 'Create label'),
        'The label is printed.',
      ),
      step(
        'poll-tracking',
        interact(
          'tracking-service',
          'parcel-carrier',
          'Fetch tracking events',
          'http',
          'request-response',
        ),
        'Tracking asks the carrier for news.',
      ),
      step(
        'announce-delivered',
        publish('tracking-service', 'shipment-events', 'Parcel delivered'),
        'Tracking announces the delivery.',
      ),
      step(
        'tell-customer',
        hear('shipment-events', 'notification-service', 'Parcel delivered'),
        'The customer is told the parcel arrived.',
      ),
      { type: 'end', id: 'parcel-delivered', outcome: 'success' },
    ],
  };

  const listProduct: Flow = {
    id: 'list-product',
    name: 'A seller lists a product',
    trigger: 'A seller puts a new product up for sale in the seller portal.',
    phases: [
      {
        id: 'describe',
        name: 'Describe',
        description: 'The seller describes the product.',
        startStepId: 'create-listing',
      },
      {
        id: 'check',
        name: 'Check',
        description: 'The catalog checks that the product is complete.',
        startStepId: 'validate-product',
      },
      {
        id: 'publish',
        name: 'Publish',
        description: 'The product goes on sale and becomes searchable.',
        startStepId: 'announce-listing',
      },
    ],
    steps: [
      step(
        'create-listing',
        call('seller-portal', 'listing-service', 'Create listing'),
        'The seller enters the product.',
      ),
      step(
        'create-product',
        call('listing-service', 'product-service', 'Create product'),
        'The listing creates the product in the catalog.',
      ),
      step(
        'upload-media',
        call('seller-portal', 'media-service', 'Upload media'),
        'The seller adds photos.',
      ),
      step(
        'validate-product',
        call('product-service', 'product-validation-service', 'Validate product'),
        'The product is checked for completeness.',
      ),
      step(
        'set-price',
        call('listing-service', 'price-service', 'Update price'),
        "The seller's price is set.",
      ),
      step(
        'announce-listing',
        publish('listing-service', 'seller-events', 'Listing published'),
        'The listing is announced.',
      ),
      step(
        'announce-product',
        publish('product-service', 'product-events', 'Product changed'),
        'The catalog announces the new product.',
      ),
      step(
        'index-product',
        hear('product-events', 'indexing-service', 'Product changed'),
        'Search indexes the product.',
      ),
      { type: 'end', id: 'product-listed', outcome: 'success' },
    ],
  };

  const search: Flow = {
    id: 'search-products',
    name: 'Search for products',
    trigger: 'A customer types in the search box of the app.',
    steps: [
      step(
        'suggest',
        interact(
          'android-app',
          'storefront-gateway',
          'Get suggestions',
          'http',
          'request-response',
        ),
        'The app suggests words as the customer types.',
      ),
      step(
        'search',
        call('storefront-api', 'search-service', 'Search products'),
        'The customer searches.',
      ),
      step(
        'rank',
        call('search-service', 'ranking-service', 'Rank products'),
        'The results are ordered.',
      ),
      step(
        'price-results',
        call('search-service', 'price-service', 'List prices'),
        'The results show current prices.',
      ),
      { type: 'end', id: 'results-shown', outcome: 'success' },
    ],
  };
  return [placeOrder, shipOrder, listProduct, search];
}

/** The ids of what every domain has besides its own parts. */
function extrasOf(domain: DomainSpec) {
  return {
    backOffice: `${domain.id}-back-office`,
    console: `${domain.id}-admin`,
    api: `${domain.id}-back-office-api`,
    audit: `${domain.id}-audit-log`,
    deadLetters: `${domain.id}-dead-letters`,
    metrics: `${domain.id}-metrics-job`,
  };
}

/** One cloud account with a production and a staging cluster, and the warehouses on premises. */
function marketplaceDeployments(components: Component[]): {
  resources: DeploymentResource[];
  deployments: Deployment[];
} {
  const resources: DeploymentResource[] = [
    {
      id: 'cloud-account',
      name: 'Marketplace cloud account',
      kind: 'cloud-account',
      provider: 'aws',
    },
    {
      id: 'cloud-region',
      name: 'eu-west-1',
      kind: 'region',
      provider: 'aws',
      parentId: 'cloud-account',
    },
    {
      id: 'production-cluster',
      name: 'Production cluster',
      kind: 'cluster',
      provider: 'aws',
      parentId: 'cloud-region',
      environmentId: 'production',
    },
    {
      id: 'staging-cluster',
      name: 'Staging cluster',
      kind: 'cluster',
      provider: 'aws',
      parentId: 'cloud-region',
      environmentId: 'staging',
    },
    {
      id: 'warehouse-datacenter',
      name: 'Warehouse data center',
      kind: 'datacenter',
      provider: 'on-premise',
    },
    {
      id: 'warehouse-cluster',
      name: 'Warehouse cluster',
      kind: 'cluster',
      provider: 'on-premise',
      parentId: 'warehouse-datacenter',
      environmentId: 'production',
    },
  ];
  for (const domain of DOMAINS) {
    const onPremise = domain.id === 'fulfilment';
    resources.push({
      id: `${domain.id}-namespace`,
      name: domain.id,
      kind: 'namespace',
      provider: onPremise ? 'on-premise' : 'aws',
      parentId: onPremise ? 'warehouse-cluster' : 'production-cluster',
    });
  }
  resources.push({
    id: 'staging-namespace',
    name: 'staging',
    kind: 'namespace',
    provider: 'aws',
    parentId: 'staging-cluster',
  });
  const deployments: Deployment[] = [];
  components.forEach((component, index) => {
    if (!component.domainId) return;
    deployments.push({
      id: `${component.id}-production`,
      componentId: component.id,
      resourceId: `${component.domainId}-namespace`,
      environmentId: 'production',
    });
    if (component.kind === 'service' && index % 3 === 0)
      deployments.push({
        id: `${component.id}-staging`,
        componentId: component.id,
        resourceId: 'staging-namespace',
        environmentId: 'staging',
      });
  });
  return { resources, deployments };
}

/** An OpenAPI document with one operation for each name, its method and path read from it. */
function openApi(id: string, serviceName: string, operations: string[]): Document {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const operation of operations) {
    const [verb = '', ...rest] = operation.split(' ');
    const object = slug(rest.join(' ') || 'item');
    const method =
      /^(Get|List|Search|Look|Fetch|Check|Validate|Rank|Select|Calculate|Convert|Choose|Score|Plan|Split)$/.test(
        verb,
      )
        ? 'get'
        : /^(Update|Change|Hide|Approve|Confirm)$/.test(verb)
          ? 'put'
          : /^(Remove|Cancel|Release|Delete)$/.test(verb)
            ? 'delete'
            : 'post';
    const path = `/${object}${method === 'post' && !/^(Start|Create|Register|Add|Upload)$/.test(verb) ? `/${slug(verb)}` : method === 'get' && /^(List|Search)$/.test(verb) ? '' : method === 'post' ? '' : '/{id}'}`;
    paths[path] = {
      ...(paths[path] ?? {}),
      [method]: {
        operationId: camel(operation),
        summary: operation,
        ...(path.includes('{id}')
          ? { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }] }
          : {}),
        ...(method === 'post' || method === 'put'
          ? {
              requestBody: {
                content: {
                  'application/json': { schema: { $ref: '#/components/schemas/Resource' } },
                },
              },
            }
          : {}),
        responses: {
          '200': {
            description: 'Done.',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/Resource' } } },
          },
          '404': { description: 'Not found.' },
        },
      },
    };
  }
  // "Storefront API" is the name of its own API already.
  const title = /\bAPI$/.test(serviceName) ? serviceName : `${serviceName} API`;
  return {
    id,
    name: title,
    format: 'openapi',
    formatVersion: '3.1.0',
    documentVersion: '1.0.0',
    mediaType: 'application/json',
    content: JSON.stringify({
      openapi: '3.1.0',
      info: { title, version: '1.0.0' },
      paths,
      components: {
        schemas: {
          Resource: {
            type: 'object',
            required: ['id'],
            properties: {
              id: { type: 'string' },
              status: { type: 'string' },
              updatedAt: { type: 'string', format: 'date-time' },
            },
          },
        },
      },
    }),
  };
}

/** "Java/Spring Boot" → a language and a framework; a product for functions. */
function technology(text: string, product?: string): Component['technology'] {
  const [language = text, framework] = text.split('/');
  return {
    language,
    ...(framework ? { framework } : {}),
    ...(product ? { product } : {}),
  };
}

function slug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function words(text: string): string {
  return text.replace(/[_-]+/g, ' ');
}

function camel(text: string): string {
  return slug(text).replace(/-([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
}

/** A small seedable pseudo-random generator, so that the dataset is the same every time. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}
