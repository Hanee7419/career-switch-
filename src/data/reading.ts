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
};

type K = keyof typeof posts;

// Two or three posts per week, matched to what that week covers.
const byWeek: Record<number, K[]> = {
  1: ['algoLldBlog'],
  2: ['netflixFault'],
  3: ['discordBillions'],
  4: ['stripeIdem', 'algoLld'],
  5: ['awesomeLld', 'netflixSimian'],
  6: ['stripeRate', 'githubRate'],
  7: ['ticketLld', 'netflixEvcache'],
  8: ['netflixZuul', 'uberPush'],
  9: ['instagramIds', 'dynamo', 'netflixGlobalCache'],
  10: ['urlShortener', 'cloudflareCount'],
  11: ['razorpayNotif', 'slackRealtime', 'twitterTimeline'],
  12: ['dropboxAtf', 'airbnbPayments'],
  13: ['netflixOpenConnect', 'cashfreeNotif'],
  14: ['dropboxMagic', 'discordSearch'],
  15: ['discordTrillions', 'flickrIds'],
  16: ['netflixZuul', 'netflixFault'],
};

export const readingFor = (weekN: number): Post[] => (byWeek[weekN] ?? []).map((k) => posts[k]);
export const allPosts: Post[] = Object.values(posts);
