# Triage labels

The `triage` skill moves issues through five canonical roles. Issues are local markdown files (`issue-tracker.md`), so a role is recorded as the `Status:` line of the issue file. This repo uses the default vocabulary: each status string equals its role name.

| Role             | `Status:` value    | Meaning                                             |
| ---------------- | ------------------ | --------------------------------------------------- |
| needs-triage     | `needs-triage`     | New, unreviewed; entry point to the queue.          |
| needs-info       | `needs-info`       | Blocked awaiting clarification from the reporter.   |
| ready-for-agent  | `ready-for-agent`  | Scoped and ready for an agent to implement.         |
| ready-for-human  | `ready-for-human`  | Needs a human decision or action before proceeding. |
| wontfix          | `wontfix`          | Closed without action; out of scope or rejected.    |

Set the status by editing the `Status:` line of the issue file. No labels need creating.
