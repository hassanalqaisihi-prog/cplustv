/**
 * Returns the next playable item in a circular playlist.
 * A negative result means the playlist has no entries.
 */
export function getNextCircularPlaylistIndex(currentIndex: number, itemCount: number) {
  if (itemCount <= 0) return -1;
  if (currentIndex < 0 || currentIndex >= itemCount) return 0;
  return (currentIndex + 1) % itemCount;
}

export function toYoutubeEmbedUrl(videoId: string, autoplay = true) {
  const params = new URLSearchParams({ enablejsapi: "1", origin: window.location.origin, rel: "0" });
  if (autoplay) params.set("autoplay", "1");
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}
