import type { Metadata } from 'next';
import Link from 'next/link';
import { PublicPage } from '@/components/public/public-page';

export const metadata: Metadata = {
  title: 'Privacy policy — HomeGenny',
  description: 'What the HomeGenny staff and family apps collect, why, who it is shared with, and how to delete your account.',
};

// QA WP1.12. Written from what the apps really collect. A DRAFT: a lawyer checks it before launch.
export default function PrivacyPolicyPage() {
  return (
    <PublicPage title="Privacy policy" updated="22 December 2026">
      <div className="rounded-xl border border-orange-500/30 bg-orange-500/5 p-4 text-sm text-orange-200">
        Draft. This policy is being checked by a lawyer before the apps launch. Until then it describes what the apps collect today.
      </div>

      <p>
        HomeGenny places caretakers, nurses and cooks in family homes. This policy covers the HomeGenny app used by staff and by
        families, and the homegenny.com website used by our office team. It explains what we collect, why, who we share it with, how
        long we keep it, and how you can ask us to delete your account.
      </p>

      <h2>What we collect from everyone</h2>
      <ul>
        <li><b>Mobile number</b>, to sign you in with a one-time code.</li>
        <li><b>Name</b> and the details you fill in on your profile.</li>
        <li><b>A phone notification token</b>, so we can send you alerts. It is removed when you log out.</li>
      </ul>

      <h2>From staff</h2>
      <ul>
        <li><b>Identity and background:</b> date of birth, address, Aadhaar number, photos of ID documents (such as Aadhaar and PAN), the result of the Aadhaar check, and police verification.</li>
        <li><b>Training and certification:</b> quiz answers and a short recorded video.</li>
        <li><b>Work records:</b> check-in and check-out times, a selfie at check-in, and your location when you check in and while you are on duty (about every 5 minutes). Location is not collected when you are off duty.</li>
        <li><b>Care proof:</b> photos and notes you add for tasks such as medicines, meals and health readings.</li>
        <li><b>Pay:</b> bank account details, salary, advances, PF and ESI details, and salary slips.</li>
        <li><b>Emergency contact</b> name and number.</li>
      </ul>

      <h2>From families</h2>
      <ul>
        <li><b>Home address and location</b>, so staff can reach you and check-ins can be confirmed.</li>
        <li><b>Details of the person being cared for:</b> age, health conditions, allergies, mobility, medicines, health readings (such as blood pressure and sugar), diet, doctor and emergency contact. You choose what to share.</li>
        <li><b>Bookings and feedback:</b> requests, menus, ratings and approvals of attendance.</li>
        <li><b>Billing:</b> invoices, and GST and PAN details if you give them.</li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To match staff to families, schedule visits, and confirm that work was done.</li>
        <li>To keep the person being cared for safe: for example, an alert to the family when a health reading is out of range.</li>
        <li>To pay staff and bill families, and to meet our duties under labour, tax and other laws.</li>
        <li>To check the identity and background of staff before they enter a home.</li>
        <li>To prevent fraud and to look into complaints and incidents.</li>
      </ul>
      <p>We do not sell your data and we do not use it for advertising.</p>

      <h2>Who sees it</h2>
      <ul>
        <li><b>Staff</b> see the address, care plan and health details of the family they are placed with, only while placed there.</li>
        <li><b>Families</b> see the name, photo, attendance and care proof of the staff placed with them.</li>
        <li><b>Our office team</b> (relationship managers, HR, finance, administrators) sees what their role needs.</li>
        <li><b>Service providers</b> that work for us: hosting of our servers and files, phone notifications (Google Firebase), identity checks of Aadhaar, and maps. They may use the data only to provide their service to us.</li>
        <li><b>Authorities</b>, when the law requires it.</li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        We keep your account while you use HomeGenny. When your account is deleted we remove your login and personal profile. Salary,
        attendance, tax and invoice records are kept for as long as the law requires, and records needed for an open complaint, incident
        or legal claim are kept until it is closed.
      </p>

      <h2>Your choices</h2>
      <ul>
        <li>You can see and correct your profile in the app.</li>
        <li>You can turn off phone notifications in your phone&apos;s settings.</li>
        <li>
          You can ask us to delete your account: in the app under <b>Profile → Delete account</b>, or on the{' '}
          <Link href="/delete-account" className="text-orange-300 underline">delete account page</Link>.
        </li>
      </ul>

      <h2>Security</h2>
      <p>
        Data travels over encrypted connections. Office accounts are protected by passwords and, for administrators, a second sign-in
        step. Access inside HomeGenny is limited by role and by branch.
      </p>

      <h2>Children</h2>
      <p>The apps are not meant for anyone under 18. Details of a child being cared for are given by their family.</p>

      <h2>Changes</h2>
      <p>If we change this policy we will update this page and the date at the top, and tell you in the app if the change is important.</p>
    </PublicPage>
  );
}
