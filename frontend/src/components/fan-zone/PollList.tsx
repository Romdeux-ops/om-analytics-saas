import { PollCard } from "@/src/components/fan-zone/PollCard";
import { isPollOpen } from "@/src/lib/fan-zone/polls";
import type { PollView } from "@/src/lib/fan-zone/types";

interface PollListProps {
  polls: PollView[];
  onChanged?: () => void;
}

/** Les sondages ouverts, puis ceux dont la date de clôture est passée. Un sondage fermé par un administrateur n'est plus lu. */
export function PollList({ polls, onChanged }: PollListProps) {
  if (!polls.length) return null;

  const open = polls.filter((poll) => isPollOpen(poll));
  const ended = polls.filter((poll) => !isPollOpen(poll));

  return (
    <div className="space-y-10">
      <PollSection title="Le vote du virage" label="Sondages actifs" polls={open} featureFirst onChanged={onChanged} />
      <PollSection title="Votes terminés" label="Sondages terminés" polls={ended} onChanged={onChanged} />
    </div>
  );
}

interface PollSectionProps extends PollListProps {
  title: string;
  label: string;
  featureFirst?: boolean;
}

function PollSection({ title, label, polls, featureFirst = false, onChanged }: PollSectionProps) {
  if (!polls.length) return null;

  return (
    <section className="space-y-5" aria-label={label}>
      <h2 className="flex items-baseline justify-between border-t-[6px] border-ink pt-2">
        <span className="display text-3xl">{title}</span>
        <span className="label text-ink/50">{polls.length} sondage{polls.length > 1 ? "s" : ""}</span>
      </h2>
      {polls.map((poll, i) => (
        <PollCard
          key={`${poll.id}-${poll.user_vote_option_id}`}
          poll={poll}
          featured={featureFirst && i === 0}
          onChanged={onChanged}
        />
      ))}
    </section>
  );
}
