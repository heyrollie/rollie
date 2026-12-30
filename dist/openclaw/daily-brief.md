# Daily portfolio brief for Rollie

A job for a runtime that has its own schedule. It is installed paused, and the person turns it on. Rollie sends nothing
for it: the runtime runs it and the message goes where the runtime already talks to the person. It makes one read and
changes nothing.

- Name: Rollie portfolio brief
- Schedule: once a day at 08:00 in the person's time zone (`0 8 * * *`)
- State when installed: paused
- Tool it uses: `rollie_get_overview`

Prompt:

> Call `rollie_get_overview` once. In at most five short lines, say how each Rollie portfolio moved since yesterday, what
> happened to anything suggested, and the one thing that waits on me, with its link. Mark paper portfolios as paper. If
> nothing changed, say that in one line. Change nothing.
