import { LegalDocumentPage } from '@/components/legal/legal-document-page';

export const metadata = { title: 'Terms & Conditions for Clients · HomeGenny' };

export default function TermsPage() {
  return <LegalDocumentPage type="client-terms" />;
}
