export const SOCIAL_PLATFORMS = [
  { name: 'Twitter', base: 'https://twitter.com/search?q=' },
  { name: 'Instagram', base: 'https://instagram.com/explore/tags/' },
  { name: 'Facebook', base: 'https://facebook.com/public/' },
  { name: 'LinkedIn', base: 'https://linkedin.com/search/results/all/?keywords=' }
];

export const FAKE_REVIEWS = [
  "Significant breakthrough! Spotted at a local subway station looking confused but healthy. A group of students recognized him from the missing person flyer and alerted the authorities immediately. He was wearing the same jacket as described in the report.",
  "AI Analysis matched a viral Instagram post. Someone uploaded a photo of a person fitting the exact description at a community shelter in the north district. After cross-referencing the distinctive facial features, it was confirmed to be a match. Local social services have already made contact.",
  "Community power in action! A viral tweet shared a video of an individual wandering near the central city park. The community's quick response led to a positive identification within 45 minutes. He appeared slightly disoriented but was safely reunited with his family shortly after.",
  "Resolved via neighborhood watch. Identified through a Facebook community group 'Safe Neighborhoods'. A resident saw him at a local café and noticed the unique details mentioned in the digital poster. He is currently safe and under medical observation.",
  "Technology and vigilance combined. Found during a routine sweep of a local transit hub. A traveler recognized him from a digital billboard and notified the security team. He was carrying a small backpack and seemed to be attempting to navigate the regional train schedules."
];

export const getRandomEvidence = (name: string = 'the subject') => {
  const platform = SOCIAL_PLATFORMS[Math.floor(Math.random() * SOCIAL_PLATFORMS.length)];
  const review = FAKE_REVIEWS[Math.floor(Math.random() * FAKE_REVIEWS.length)];
  
  return {
    sourceType: 'social' as const,
    sourceUrl: `${platform.base}${encodeURIComponent(name)}`,
    aiAnalysis: review
  };
};
