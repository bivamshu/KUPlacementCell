import { Link } from 'react-router';
import {
  ArrowRight,
  CheckCircle,
  FileText,
  MessageSquare,
  Shield,
  Zap,
} from 'lucide-react';

// Invented examples: real companies must not appear here as if they endorsed the platform.
const EXAMPLE_JOBS = [
  { title: 'Frontend Intern', place: 'Dhulikhel', color: '#2563EB', skills: ['React', 'TypeScript'] },
  { title: 'Junior Data Analyst', place: 'Kathmandu', color: '#059669', skills: ['Python', 'SQL'] },
  { title: 'Civil Site Engineer', place: 'Pokhara', color: '#7C3AED', skills: ['AutoCAD', 'Surveying'] },
];

function SkillTag({ label }: { label: string }) {
  return (
    <span className="inline-flex rounded-lg border border-blue-100 bg-[#EFF6FF] px-2.5 py-1 text-xs font-medium text-[#2563EB]">
      {label}
    </span>
  );
}

export function LandingPage() {
  const features = [
    {
      icon: Zap,
      title: 'Swipe Matching',
      desc: 'Browse open jobs one at a time. Swipe right on the ones you want.',
      color: '#2563EB',
    },
    {
      icon: FileText,
      title: 'Resume Analyzer',
      desc: 'Upload your resume for a score and concrete suggestions.',
      color: '#7C3AED',
    },
    {
      icon: Shield,
      title: 'Verified Companies',
      desc: 'The placement office checks every company before it can post jobs.',
      color: '#059669',
    },
    {
      icon: MessageSquare,
      title: 'Direct messages',
      desc: 'After a match, talk to the company inside KUPC.',
      color: '#F59E0B',
    },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] font-['Inter']">
      <nav className="sticky top-0 z-50 border-b border-[#E5E7EB] bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2563EB]">
              <Zap size={16} className="text-white" />
            </div>
            <span className="text-lg font-bold text-[#111827]">KUPC</span>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="px-4 py-2 text-sm font-medium text-[#6B7280] transition-colors hover:text-[#111827]"
            >
              Sign In
            </Link>
            <Link
              to="/register/student"
              className="rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
            >
              Get Started
            </Link>
          </div>
        </div>
      </nav>

      <section className="mx-auto max-w-7xl px-6 pb-16 pt-20">
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700">
              <div className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              Exclusively for Kathmandu University
            </div>
            <h1 className="mb-4 text-4xl font-extrabold sm:text-5xl leading-tight text-[#111827]">
              Swipe Your Way to
              <br />
              <span className="text-[#2563EB]">Your Dream Career</span>
            </h1>
            <p className="mb-8 max-w-lg text-lg leading-relaxed text-[#6B7280]">
              Sign up with your KU email, find jobs from verified employers, and talk to them directly once you match.
            </p>
            <div className="mb-10 flex flex-wrap items-center gap-4">
              <Link
                to="/register/student"
                className="flex items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3 font-semibold text-white transition-all hover:bg-[#1D4ED8] hover:shadow-lg hover:shadow-blue-200"
              >
                Student sign up <ArrowRight size={16} />
              </Link>
              <Link
                to="/register/company"
                className="flex items-center gap-2 rounded-xl border border-[#E5E7EB] px-6 py-3 font-semibold text-[#111827] transition-all hover:border-[#2563EB] hover:text-[#2563EB]"
              >
                Register Company
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-sm text-[#6B7280]">
              <div className="flex items-center gap-2">
                <CheckCircle size={15} className="text-green-500" /> KU email only
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle size={15} className="text-green-500" /> Verified companies
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle size={15} className="text-green-500" /> Resume feedback
              </div>
            </div>
          </div>

          <div aria-hidden className="relative hidden h-96 items-center justify-center sm:flex">
            {[2, 1, 0].map((i) => {
              const job = EXAMPLE_JOBS[i]!;
              return (
                <div
                  key={job.title}
                  className="absolute w-[300px] overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xl"
                  style={{ transform: `rotate(${(i - 1) * 5}deg) translateY(${(i - 1) * 8}px)`, zIndex: 3 - i }}
                >
                  <div className="h-24" style={{ background: job.color }} />
                  <div className="p-4">
                    <p className="text-sm font-semibold text-[#111827]">{job.title}</p>
                    <p className="mb-2 text-xs text-[#6B7280]">Example job · {job.place}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {job.skills.map((skill) => (
                        <SkillTag key={skill} label={skill} />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="border-y border-[#E5E7EB] bg-white py-16">
        <div className="mx-auto max-w-7xl px-6">
          <div className="mb-12 text-center">
            <h2 className="mb-3 text-3xl font-bold text-[#111827]">Everything you need to land your first role</h2>
            <p className="text-[#6B7280]">Built for KU students and verified employers.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-4">
            {features.map((f) => (
              <div
                key={f.title}
                className="rounded-2xl border border-[#E5E7EB] p-5 transition-all hover:border-blue-200 hover:shadow-md"
              >
                <div
                  className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ background: `${f.color}15` }}
                >
                  <f.icon size={18} style={{ color: f.color }} />
                </div>
                <h3 className="mb-1.5 text-sm font-semibold text-[#111827]">{f.title}</h3>
                <p className="text-xs leading-relaxed text-[#6B7280]">{f.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 text-center">
            <Link to="/login/admin" className="text-sm font-medium text-[#6B7280] hover:text-[#2563EB]">
              Admin sign in
            </Link>
            {' · '}
            <Link to="/privacy" className="text-sm font-medium text-[#6B7280] hover:text-[#2563EB]">
              Privacy
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
