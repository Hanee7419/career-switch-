// Engineering blog posts for LLD and HLD, read on Sunday evenings.
// All links checked December 2026.

export type Post = { title: string; source: string; url: string; kind: 'LLD' | 'HLD' };

const P = (kind: Post['kind'], source: string, title: string, url: string): Post => ({ kind, source, title, url });

export const posts = {
  stripeIdem: P('HLD', 'Stripe', 'Designing robust and predictable APIs with idempotency', 'https://stripe.com/blog/idempotency'),
  stripeRate: P('HLD', 'Stripe', 'Scaling your API with rate limiters', 'https://stripe.com/blog/rate-limiters'),
  githubRate: P('HLD', 'GitHub', 'How we scaled the GitHub API with a sharded, replicated rate limiter in Redis', 'https://github.blog/engineering/infrastructure/how-we-scaled-github-api-sharded-replicated-rate-limiter-redis/'),
  cloudflareCount: P('HLD', 'Cloudflare', 'Counting things, a lot of different things', 'https://blog.cloudflare.com/counting-things-a-lot-of-different-things/'),
  algoLld: P('LLD', 'AlgoMaster', 'Low Level Design — start here (free course)', 'https://algomaster.io/learn/lld/course-introduction'),
  algoLldBlog: P('LLD', 'AlgoMaster', 'LLD articles: OOP, SOLID, UML class diagrams', 'https://blog.algomaster.io/t/low-level-design'),
  awesomeLld: P('LLD', 'GitHub', 'awesome-low-level-design: problems with Java solutions', 'https://github.com/ashishps1/awesome-low-level-design'),
  ticketLld: P('LLD', 'techinterview.org', 'Ticket booking system low-level design (seat holds, locking)', 'https://www.techinterview.org/post/3233467045/lld-ticket-booking/'),
  netflixFault: P('HLD', 'Netflix', 'Fault tolerance in a high volume, distributed system (Hystrix)', 'https://techblog.netflix.com/2012/02/fault-tolerance-in-high-volume.html'),
  netflixEvcache: P('HLD', 'Netflix', 'Announcing EVCache: distributed in-memory datastore', 'https://medium.com/netflix-techblog/announcing-evcache-distributed-in-memory-datastore-for-cloud-c26a698c27f7'),
  netflixZuul: P('HLD', 'Netflix', 'Zuul 2: the journey to asynchronous, non-blocking systems', 'https://netflixtechblog.com/zuul-2-the-netflix-journey-to-asynchronous-non-blocking-systems-45947377fb5c'),
  netflixSimian: P('HLD', 'Netflix', 'The Netflix Simian Army (Chaos Monkey)', 'https://techblog.netflix.com/2011/07/netflix-simian-army.html'),
  netflixOpenConnect: P('HLD', 'Netflix', 'Open Connect overview: how Netflix built its own CDN', 'https://openconnect.netflix.com/Open-Connect-Overview.pdf'),
  netflixGlobalCache: P('HLD', 'Netflix (InfoQ)', 'Building a global caching system at Netflix', 'https://www.infoq.com/articles/netflix-global-cache/'),
  uberPush: P('HLD', 'Uber', 'Uber’s real-time push platform', 'https://www.uber.com/blog/real-time-push-platform/'),
  discordBillions: P('HLD', 'Discord', 'How Discord stores billions of messages', 'https://discord.com/blog/how-discord-stores-billions-of-messages'),
  discordTrillions: P('HLD', 'Discord', 'How Discord stores trillions of messages', 'https://discord.com/blog/how-discord-stores-trillions-of-messages'),
  discordSearch: P('HLD', 'Discord', 'How Discord indexes trillions of messages', 'https://discord.com/blog/how-discord-indexes-trillions-of-messages'),
  instagramIds: P('HLD', 'Instagram', 'Sharding & IDs at Instagram', 'https://instagram-engineering.com/sharding-ids-at-instagram-1cf5a71e5a5c'),
  flickrIds: P('HLD', 'Flickr', 'Ticket servers: distributed unique primary keys on the cheap', 'https://code.flickr.net/2010/02/08/ticket-servers-distributed-unique-primary-keys-on-the-cheap/'),
  dynamo: P('HLD', 'Amazon', 'Amazon’s Dynamo (consistent hashing, quorums, vector clocks)', 'https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html'),
  urlShortener: P('HLD', 'Karan Pratap Singh', 'System design: URL shortener', 'https://dev.to/karanpratapsingh/system-design-url-shortener-10i5'),
  razorpayNotif: P('HLD', 'Razorpay', 'How Razorpay’s notification service handles increasing load', 'https://medium.com/razorpay-engineering/how-razorpays-notification-service-handles-increasing-load-f787623a490f'),
  cashfreeNotif: P('HLD', 'Cashfree', 'How we built a scalable notification service', 'https://www.cashfree.com/blog/building-scaleable-notification-service/'),
  slackRealtime: P('HLD', 'Slack', 'Real-time messaging at Slack', 'https://slack.engineering/real-time-messaging/'),
  twitterTimeline: P('HLD', 'High Scalability', 'The architecture Twitter uses for timelines (fan-out)', 'https://highscalability.com/the-architecture-twitter-uses-to-deal-with-150m-active-users/'),
  dropboxAtf: P('HLD', 'Dropbox', 'How we designed Dropbox ATF: an async task framework', 'https://dropbox.tech/infrastructure/asynchronous-task-scheduling-at-dropbox'),
  dropboxMagic: P('HLD', 'Dropbox', 'Inside the Magic Pocket (exabyte blob storage)', 'https://dropbox.tech/infrastructure/inside-the-magic-pocket'),
  airbnbPayments: P('HLD', 'Airbnb', 'Avoiding double payments in a distributed payments system', 'https://medium.com/airbnb-engineering/avoiding-double-payments-in-a-distributed-payments-system-2981f6b070bb'),
  linkedinLog: P('HLD', 'LinkedIn', 'The Log: what every software engineer should know about real-time data', 'https://engineering.linkedin.com/distributed-systems/log-what-every-software-engineer-should-know-about-real-time-datas-unifying'),
  metaTao: P('HLD', 'Meta', 'TAO: the power of the graph', 'https://engineering.fb.com/2013/06/25/core-infra/tao-the-power-of-the-graph/'),
  uberDoma: P('HLD', 'Uber', 'Introducing Domain-Oriented Microservice Architecture', 'https://www.uber.com/blog/microservice-architecture/'),
  pinterestShard: P('HLD', 'Pinterest', 'Sharding Pinterest: how we scaled our MySQL fleet', 'https://medium.com/pinterest-engineering/sharding-pinterest-how-we-scaled-our-mysql-fleet-3f341e96ca6f'),
  zerodhaScaling: P('HLD', 'Zerodha', 'Scaling with common sense', 'https://zerodha.tech/blog/scaling-with-common-sense/'),
  shopifyPods: P('HLD', 'Shopify', 'A pods architecture to allow Shopify to scale', 'https://shopify.engineering/a-pods-architecture-to-allow-shopify-to-scale'),
  shopifyShards: P('HLD', 'Shopify', 'Shard balancing at terabyte scale (moving shops online)', 'https://shopify.engineering/blogs/engineering/mysql-database-shard-balancing-terabyte-scale'),
  swiggyChallenges: P('HLD', 'Swiggy', 'A brief introduction to engineering challenges at Swiggy', 'https://bytes.swiggy.com/engineering-challenges-at-swiggy-430dea6c86a3'),
  swiggyLogistics: P('HLD', 'Swiggy', 'Re-architecting Swiggy’s logistics systems', 'https://bytes.swiggy.com/re-architecting-swiggys-logistics-systems-ddf301a29fa0'),
  buildersRetries: P('HLD', 'Amazon Builders’ Library', 'Timeouts, retries, and backoff with jitter', 'https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/'),
};

type K = keyof typeof posts;

// Two or three posts per week, matched to what that week covers.
const byWeek: Record<number, K[]> = {
  1: ['algoLldBlog', 'zerodhaScaling'],
  2: ['netflixFault', 'buildersRetries'],
  3: ['discordBillions', 'pinterestShard'],
  4: ['stripeIdem', 'algoLld'],
  5: ['awesomeLld', 'netflixSimian'],
  6: ['stripeRate', 'githubRate'],
  7: ['ticketLld', 'netflixEvcache', 'uberDoma'],
  8: ['netflixZuul', 'uberPush'],
  9: ['instagramIds', 'dynamo', 'netflixGlobalCache', 'linkedinLog'],
  10: ['urlShortener', 'cloudflareCount', 'metaTao'],
  11: ['razorpayNotif', 'slackRealtime', 'twitterTimeline', 'swiggyChallenges'],
  12: ['dropboxAtf', 'airbnbPayments', 'shopifyPods'],
  13: ['netflixOpenConnect', 'cashfreeNotif', 'swiggyLogistics'],
  14: ['dropboxMagic', 'discordSearch', 'shopifyShards'],
  15: ['discordTrillions', 'flickrIds'],
  16: ['netflixZuul', 'netflixFault'],
};

export const readingFor = (weekN: number): Post[] => (byWeek[weekN] ?? []).map((k) => posts[k]);
export const allPosts: Post[] = Object.values(posts);

// Company engineering blogs to follow (read one new post a week beyond the plan).
export type Blog = { name: string; url: string; region: 'Global' | 'India' | 'Explainers' };
export const blogs: Blog[] = [
  { name: 'Netflix Tech Blog', url: 'https://netflixtechblog.com', region: 'Global' },
  { name: 'Uber Engineering', url: 'https://www.uber.com/blog/engineering/', region: 'Global' },
  { name: 'Airbnb Tech Blog', url: 'https://medium.com/airbnb-engineering', region: 'Global' },
  { name: 'Engineering at Meta', url: 'https://engineering.fb.com', region: 'Global' },
  { name: 'LinkedIn Engineering', url: 'https://engineering.linkedin.com/blog', region: 'Global' },
  { name: 'Pinterest Engineering', url: 'https://medium.com/pinterest-engineering', region: 'Global' },
  { name: 'Shopify Engineering', url: 'https://shopify.engineering', region: 'Global' },
  { name: 'Stripe Engineering', url: 'https://stripe.com/blog/engineering', region: 'Global' },
  { name: 'Discord Engineering', url: 'https://discord.com/category/engineering', region: 'Global' },
  { name: 'Slack Engineering', url: 'https://slack.engineering', region: 'Global' },
  { name: 'Dropbox Tech', url: 'https://dropbox.tech', region: 'Global' },
  { name: 'Cloudflare Blog', url: 'https://blog.cloudflare.com', region: 'Global' },
  { name: 'GitHub Engineering', url: 'https://github.blog/engineering/', region: 'Global' },
  { name: 'Instagram Engineering', url: 'https://instagram-engineering.com', region: 'Global' },
  { name: 'DoorDash Engineering', url: 'https://careersatdoordash.com/blog/category/engineering/', region: 'Global' },
  { name: 'Spotify Engineering', url: 'https://engineering.atspotify.com', region: 'Global' },
  { name: 'Lyft Engineering', url: 'https://eng.lyft.com', region: 'Global' },
  { name: 'Grab Tech', url: 'https://engineering.grab.com', region: 'Global' },
  { name: 'Amazon Builders’ Library', url: 'https://aws.amazon.com/builders-library/', region: 'Global' },
  { name: 'Google SRE books (free)', url: 'https://sre.google/books/', region: 'Global' },
  { name: 'Zerodha Tech', url: 'https://zerodha.tech', region: 'India' },
  { name: 'Swiggy Bytes', url: 'https://bytes.swiggy.com', region: 'India' },
  { name: 'Flipkart Tech Blog', url: 'https://tech.flipkart.com', region: 'India' },
  { name: 'Razorpay Engineering', url: 'https://medium.com/razorpay-engineering', region: 'India' },
  { name: 'Cashfree Blog', url: 'https://www.cashfree.com/blog/', region: 'India' },
  { name: 'ByteByteGo (company case studies)', url: 'https://blog.bytebytego.com', region: 'Explainers' },
  { name: 'Arpit Bhayani (explains company posts)', url: 'https://arpitbhayani.me', region: 'Explainers' },
  { name: 'High Scalability', url: 'https://highscalability.com', region: 'Explainers' },
  { name: 'InfoQ architecture articles', url: 'https://www.infoq.com/architecture-design/', region: 'Explainers' },
];
