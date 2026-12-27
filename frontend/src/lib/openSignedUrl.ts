/**
 * Opens a link that must first be fetched. The tab is opened synchronously because
 * browsers block window.open() after an await.
 */
export async function openSignedUrl(getUrl: () => Promise<{ url: string }>): Promise<void> {
  const tab = window.open('', '_blank');
  try {
    const { url } = await getUrl();
    if (tab) {
      tab.opener = null;
      tab.location.replace(url);
    } else {
      window.location.assign(url);
    }
  } catch (error) {
    tab?.close();
    throw error;
  }
}
