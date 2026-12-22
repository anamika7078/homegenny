import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicPage } from '@/components/public/public-page';
import { DeleteAccountForm } from './delete-account-form';

export const metadata: Metadata = {
  title: 'Delete your account — HomeGenny',
  description: 'How to delete your HomeGenny account, what is removed and what is kept by law.',
};

// QA WP1.12 (decision D10): public page, needed for the Play Store listing.
export default function DeleteAccountPage() {
  return (
    <PublicPage title="Delete your HomeGenny account">
      <p>You can ask us to delete your HomeGenny account, whether you are a staff member or a family.</p>

      <h2>How to ask</h2>
      <ul>
        <li><b>In the app:</b> open <b>Profile</b> and tap <b>Delete account</b>.</li>
        <li><b>Here:</b> enter the mobile number of your account below. We send a one-time code to that number to make sure it is yours.</li>
      </ul>
      <p>Our team checks the request and contacts you on that number. You can withdraw the request in the app until it is completed.</p>

      <h2>What is removed</h2>
      <ul>
        <li>Your login: mobile number, email and password. You can no longer sign in to this account.</li>
        <li>Your profile: address and home location, Aadhaar number, emergency contact and links to uploaded documents.</li>
        <li>Phone notifications to your devices.</li>
      </ul>

      <h2>What we keep, and why</h2>
      <ul>
        <li>Salary, attendance, tax and invoice records, with the name on them, for as long as labour and tax laws require.</li>
        <li>Records needed for an open complaint, incident or legal claim, until it is closed.</li>
      </ul>
      <p>
        If you are still placed with a family, or still have staff placed with you, the placement is ended first. Read more in our{' '}
        <Link href="/privacy" className="text-orange-300 underline">privacy policy</Link>.
      </p>

      <h2>Request deletion</h2>
      <DeleteAccountForm />
    </PublicPage>
  );
}
