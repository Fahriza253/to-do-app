# Triage labels

Issue files record triage as a `Status:` line (see `issue-tracker.md`). Use these strings exactly — skills name the role; this repo stores the label.

| Role | `Status:` value | Use when |
| ---- | ----------------- | -------- |
| Needs triage | `needs-triage` | Maintainer must evaluate |
| Needs info | `needs-info` | Blocked on reporter input |
| Ready for agent | `ready-for-agent` | Spec complete; safe for an AFK agent |
| Ready for human | `ready-for-human` | Needs a human implementer |
| Won’t fix | `wontfix` | Closed without action |

When a skill says to apply a triage role (e.g. “AFK-ready”), write the matching `Status:` value from the table.

**Done** when the issue file’s `Status:` matches the intended role string.

## External skill names

Some installed skills (e.g. mattpocock/skills) use the same role names as the `Status:` value column. If a skill names a different string, map it to the `Status:` value here before saving the file.