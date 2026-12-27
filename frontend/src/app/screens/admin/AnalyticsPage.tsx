import { useCallback, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ErrorBanner } from '../../../components/ui-app/ErrorBanner';
import { LoadingSpinner } from '../../../components/ui-app/LoadingSpinner';
import { PageHeader } from '../../../components/ui-app/PageHeader';
import { card, select } from '../../../components/ui-app/styles';
import { adminApi, type DailyActivityDto } from '../../../lib/api';
import { useLoad } from '../../../lib/useLoad';

type Metric = Exclude<keyof DailyActivityDto, 'day'>;

const METRICS: { key: Metric; title: string; summary: 'total' | 'peak' }[] = [
  { key: 'signups', title: 'Sign-ups', summary: 'total' },
  // Daily active users overlap from day to day, so adding them up would overcount.
  { key: 'active_users', title: 'Active users', summary: 'peak' },
  { key: 'likes', title: 'Jobs liked', summary: 'total' },
  { key: 'matches', title: 'Matches', summary: 'total' },
  { key: 'messages', title: 'Messages', summary: 'total' },
];

/** `day` is a plain date; reading it as UTC and showing it as UTC keeps it on the same day everywhere. */
function dayLabel(day: string) {
  return new Date(day).toLocaleDateString(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function DailyChart({ days, metric, title, summary }: { days: DailyActivityDto[]; metric: Metric; title: string; summary: 'total' | 'peak' }) {
  const values = days.map((day) => day[metric]);
  const headline = summary === 'total' ? values.reduce((sum, value) => sum + value, 0) : Math.max(...values);
  return (
    <figure className={card}>
      <figcaption className="mb-3">
        <p className="text-sm font-medium text-[#374151]">{title}</p>
        <p className="text-2xl font-bold text-[#111827]">
          {headline.toLocaleString()}{' '}
          <span className="text-xs font-normal text-[#6B7280]">{summary === 'total' ? 'in total' : 'on the busiest day'}</span>
        </p>
      </figcaption>
      <div className="h-40">
        <ResponsiveContainer>
          <AreaChart data={days} margin={{ top: 4, right: 20, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="#F3F4F6" />
            <XAxis dataKey="day" tickFormatter={dayLabel} minTickGap={40} tick={{ fontSize: 11, fill: '#6B7280' }} axisLine={{ stroke: '#E5E7EB' }} tickLine={false} />
            <YAxis allowDecimals={false} width={32} tick={{ fontSize: 11, fill: '#6B7280' }} axisLine={false} tickLine={false} />
            <Tooltip labelFormatter={(day) => dayLabel(String(day))} formatter={(value) => [value, title]} itemStyle={{ color: '#111827' }} />
            <Area type="linear" dataKey={metric} stroke="#2563EB" strokeWidth={2} fill="#2563EB" fillOpacity={0.1} activeDot={{ r: 4, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}

export function AnalyticsPage() {
  const [range, setRange] = useState(30);
  const load = useCallback(async () => {
    const [days, overview] = await Promise.all([adminApi.activity(range), adminApi.overview()]);
    return { days, skills: overview.top_skills };
  }, [range]);
  const { data, error, loading } = useLoad(load);

  if (loading && !data) return <LoadingSpinner label="Loading analytics…" />;
  if (!data) return <div className="p-6"><ErrorBanner message={error} /></div>;

  const { days, skills } = data;
  const mostCommon = Math.max(1, ...skills.map(({ count }) => count));

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-6">
      <PageHeader
        title="Analytics"
        description="Daily activity, Nepal time."
        action={
          <select aria-label="Period" className={select} value={range} onChange={(event) => setRange(Number(event.target.value))}>
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
            <option value={90}>Last 90 days</option>
          </select>
        }
      />
      {error && <ErrorBanner message={error} />}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {METRICS.map((metric) => (
          <DailyChart key={metric.key} days={days} metric={metric.key} title={metric.title} summary={metric.summary} />
        ))}
        <section className={card}>
          <h2 className="text-sm font-medium text-[#374151]">Most common student skills</h2>
          {skills.length === 0 ? (
            <p className="mt-3 text-sm text-[#6B7280]">Skills appear after students upload resumes.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {skills.map((skill) => (
                <li key={skill.name} className="text-xs">
                  <div className="flex justify-between text-[#374151]">
                    <span>{skill.name}</span>
                    <span className="tabular-nums">{skill.count}</span>
                  </div>
                  <div className="mt-1 h-2 rounded-r bg-[#2563EB]" style={{ width: `${(skill.count / mostCommon) * 100}%` }} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <details className={card}>
        <summary className="cursor-pointer text-sm font-medium text-[#374151]">Show daily numbers as a table</summary>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-right text-sm tabular-nums">
            <thead className="text-xs text-[#6B7280]">
              <tr>
                <th className="py-1.5 text-left font-medium">Day</th>
                {METRICS.map((metric) => (
                  <th key={metric.key} className="py-1.5 pl-4 font-medium">{metric.title}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {[...days].reverse().map((day) => (
                <tr key={day.day}>
                  <td className="py-1.5 text-left">{dayLabel(day.day)}</td>
                  {METRICS.map((metric) => (
                    <td key={metric.key} className="py-1.5 pl-4">{day[metric.key]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
