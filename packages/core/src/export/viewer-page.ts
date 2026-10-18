/**
 * The meta tag of the viewer's page that names the dataset the viewer opens on its own. The
 * built page carries it empty; a deployment fills it (`domain-map site`), and the viewer then
 * opens that dataset instead of its start page.
 */
export const DATASET_META = 'domainmap-dataset';

const META = new RegExp(`<meta\\s+name="${DATASET_META}"\\s+content="[^"]*"\\s*/?>`);

export class ViewerPageError extends Error {}

/**
 * The viewer's page set to open the dataset at `url`, relative to the page. Throws when the page
 * has no such meta tag, as a page that is not a DomainMap viewer build would not.
 */
export function pageWithDataset(html: string, url: string): string {
  if (!META.test(html)) throw new ViewerPageError('the page has no dataset meta tag');
  return html.replace(META, `<meta name="${DATASET_META}" content="${escapeAttribute(url)}" />`);
}

function escapeAttribute(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
