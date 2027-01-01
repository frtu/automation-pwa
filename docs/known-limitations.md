# Known Limitations

**Not verified yet**

- Image builds, the Compose stack, `verify-security.sh` and `e2e.sh` have not completed a run.
- No real model provider, physical iPhone, Linux server or Raspberry Pi has been tested.

**By design in this version**

- One owner, one access token, no second factor. Logout clears the cookie on that device only.
- All sessions share one sandbox, its workspace and its network grants.
- The agent can delete files in outgoing and shared.
- Files added to incoming by hand have no type or size checks.
- No push notifications; a pending approval is visible only in the app.
- A message is stored once the assistant has begun to answer; a crash before that loses it.
- Conversations cannot be deleted in the app; remove their folder in `runtime/data/sessions` while
  the platform is stopped.
