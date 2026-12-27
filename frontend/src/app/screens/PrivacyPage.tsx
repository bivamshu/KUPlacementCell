import { Link } from 'react-router';

const SECTIONS = [
  {
    title: 'What we store',
    text: 'Your account email, the profile you fill in, resumes and documents you upload, the jobs you like, skip or save, your matches, and the messages you send.',
  },
  {
    title: 'Who can see it',
    text: 'A company can see your profile only through the platform, and can open your resume only after you like one of its jobs. Messages are visible to the two people in the conversation. Placement office administrators can see accounts, reports and company verification documents.',
  },
  {
    title: 'Resume analysis',
    text: 'When you upload a resume, its text is sent to OpenAI to produce your score, skills and suggestions. Do not upload a resume if you do not want it processed this way.',
  },
  {
    title: 'Deleting your data',
    text: 'You can delete your account in Settings. That removes your profile, files, matches and messages.',
  },
];

export function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] px-6 py-12 font-['Inter']">
      <main className="mx-auto max-w-2xl space-y-6">
        <Link to="/" className="text-sm font-medium text-[#2563EB] hover:underline">
          Back to KUPC
        </Link>
        <h1 className="text-3xl font-bold text-[#111827]">How KUPC uses your data</h1>
        {SECTIONS.map((section) => (
          <section key={section.title}>
            <h2 className="font-semibold text-[#111827]">{section.title}</h2>
            <p className="mt-1 leading-relaxed text-[#374151]">{section.text}</p>
          </section>
        ))}
      </main>
    </div>
  );
}
