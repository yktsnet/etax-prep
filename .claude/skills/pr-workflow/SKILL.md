---
name: pr-workflow
description: Standard flow from implementing an issue file to a local commit. Does not push or create a PR (issue-finish does).
disable-model-invocation: true
---
Execute the issue with the steps below. Pass the issue file path in $ARGUMENTS.
**Premise: the AI is responsible only up to writing code and committing locally. Push, PR creation, merge, and runtime checks are done by the user and issue-finish. Never touch the remote (origin / GitHub).**

1. Read the issue file
2. With `git status`, confirm the branch is `claude/{id}-{branch-slug}` and the working tree is clean (issue() has already created the branch and worktree). If not, report and stop
3. Read the target files and implement
4. Do the pre-submission checks per the issue's 「確認」 item and the repo CLAUDE.md's 「静的チェック / 検証手段」. Also read the code to confirm caller and import consistency. Do not run execution or deploy commands (rebuild / deploy / production start)
5. If the issue's 「保証」 section adds, changes, or retires a guarantee, update the `Guarantee:` comment right before the test in the same PR as the test, then regenerate the list with `python3 .claude/scripts/guarantees.py list --write`. A missed comment update means the implementation is incomplete. Then run `python3 .claude/scripts/guarantees.py changed` and ask the user about any existing guarantee it reports that the 「保証」 section did not approve
6. Run `git add {changed files}` and confirm `git diff --name-only --cached` exactly matches the issue's 「対象」 field (if `docs/guarantees.md` was regenerated, it must be included there too). If it does not match, go back to implementation
7. Commit (include the regenerated `docs/guarantees.md` in the same commit if it changed). Put the report in the message body (issue-finish uses this body as the PR body as is). Create no temporary files; pass it on stdin with a heredoc, in a single command:
   ```
   git commit -F - <<'EOF'
   {type}: {タイトル}

   ## 変更内容
   {issueの内容フィールドを展開}

   ## 保証
   {issueの保証節の各項目 → それを固定したテスト（ファイル・テスト名）の対応。テストを伴わない場合は Issue と同じく `なし（理由）` }

   ## 静的確認結果
   {確認項目に対する結果。git diff --name-only --cached の出力を含める}

   ## 検証手順
   {Agent側で完結しない確認（実行・デプロイ・目視）を、リポ CLAUDE.md の検証手順の雛形に従って記載。なければ省略}
   EOF
   ```
8. Run `hunk session comment list --repo . --type all` (without `--type` only live comments for agents are returned, and human notes the user left in the TUI with the `c` key etc. are not in the output). If there is any output, address it (the user's change requests or questions) and commit additionally if needed. Check only once; do not check again after addressing it (avoid endless polling). If there is no live session, just continue
9. Finish without pushing or creating a PR. Output the following:
   ✅ Committed on {branch}: {type}: {タイトル}
   Review: git diff main...{branch}
   Next: issue-finish → push・PR作成・マージ
