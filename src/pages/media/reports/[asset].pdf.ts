import type { APIRoute } from 'astro';
import { getReports } from '../../../content/queries';
import { reportAsset } from '../../../content/reportAsset';

// The public CDN permits direct downloads but can reject PDF.js requests
// carrying an Origin. Bake the same public bytes once per immutable asset.
export async function getStaticPaths() {
  const reports = await getReports();
  const assets = new Map(reports.map(report => [reportAsset(report.pdfUrl), report]));
  return [...assets].map(([asset, report]) => ({
    params: { asset }, props: { url: report.pdfUrl, size: report.pdfBytes },
  }));
}

export const GET: APIRoute = async ({ props }) => {
  const { url, size } = props;
  const response = await fetch(url, { signal: AbortSignal.timeout(30000), redirect: 'error' });
  if (!response.ok) throw new Error(`Report PDF returned ${response.status}: ${url}`);
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== size || new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') {
    throw new Error(`Invalid or incomplete report PDF: ${url}`);
  }
  return new Response(bytes, { headers: { 'content-type': 'application/pdf' } });
};
