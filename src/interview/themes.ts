/** Company "themes" that have a full walkthrough in the question bank. */
export const THEME_Q: Record<string, string> = {
  "Shopping cart, orders and inventory": "ecommerce",
  "Notification system": "notification-system",
  "Rate limiter": "rate-limiter",
  "Distributed cache or key-value store": "distributed-cache",
  "Delivery tracking": "uber",
  "Web crawler": "web-crawler",
  "Search autocomplete": "typeahead",
  "YouTube or video upload": "youtube",
  "Google Docs (collaborative editing)": "google-docs",
  "Maps or nearby search": "google-maps",
  "Distributed key-value store": "kv-store",
  "News feed": "news-feed",
  "Messenger or WhatsApp": "chat",
  "Live comments": "live-comments",
  Instagram: "instagram",
  "Top-K or trending": "top-k",
  "Proximity (nearby friends, places)": "yelp",
  "Chat or presence (Teams)": "chat",
  "File storage and sync (OneDrive)": "dropbox",
  "URL shortener": "url-shortener",
  "Calendar or email": "email-service",
  "Video streaming and CDN": "video-streaming",
  "Metrics and monitoring": "metrics-monitoring",
};

export const themeQuestion = (theme: string) => THEME_Q[theme];
