---
name: new-worktree
description: Create a linked Git worktree and add a workspace with Neovim and Pi tabs to the running Herdr window. Use when the user asks for a "new worktree" or says "create worktree", with or without a branch name.
---

Use the requested branch name. If none is given, ask for one. Run the following
from the user's current directory in Bash, passing the name as a single quoted
argument to `new_worktree`. Use an existing local branch if present; otherwise
branch from the current checkout's HEAD. Uncommitted edits stay in place unless
explicitly asked to copy them. Use the running Herdr window, respecting the
current `HERDR_APP_HOME` if set. Do not launch `herdr-here` or start another
Herdr instance.

```bash
new_worktree() (
    set -euo pipefail
    branch=$1
    git rev-parse --show-toplevel > /dev/null
    git check-ref-format "refs/heads/$branch"
    git check-ref-format --branch "$branch" > /dev/null
    command -v herdr-app > /dev/null
    command -v jq > /dev/null
    herdr-app status > /dev/null

    # The first entry identifies the main checkout even inside a linked worktree.
    IFS= read -r -d '' main < <(git worktree list --porcelain -z)
    repo=${main##*/}
    target="$HOME/repos/worktrees/$repo/$branch"
    if [[ -e $target || -L $target ]]; then
        printf 'Already exists: %s\n' "$target" >&2
        exit 1
    fi

    if git show-ref --verify --quiet "refs/heads/$branch"; then
        git worktree add "$target" "$branch"
    else
        git worktree add -b "$branch" "$target" HEAD
    fi
    cd -- "$target"
    folder=$(pwd -P)

    # Create Neovim as the first tab directly, without an extra shell tab.
    herdr-app do space.new "$(jq -nc --arg name "$branch" --arg folder "$folder" \
        '{name:$name, folder:$folder, machine:"", tab:"nvim .", argv:["nvim","."]}')" > /dev/null
    space_id=
    for ((attempt=0; attempt<30; attempt++)); do
        space_id=$(herdr-app ls | jq -r --arg folder "$folder" \
            '[.spaces[] | select(.machine == null and .folder == $folder and ([.tabs[].name] == ["nvim ."]))] | if length == 1 then .[0].id else empty end')
        [[ -z $space_id ]] || break
        sleep 0.1
    done
    if [[ -z $space_id ]]; then
        printf 'Could not identify the Herdr workspace for %s\n' "$folder" >&2
        exit 1
    fi
    terminal=$(herdr-app do tab.new "$(jq -nc --arg space "$space_id" --arg folder "$folder" --arg name "$branch" \
        '{space:$space, folder:$folder, name:$name, argv:["pi","--name",$name], focus:false}')" | jq -er '.terminal')

    # Herdr can adopt the starting terminal into a numbered tab. Find the live
    # tab by terminal ID instead of assuming the ID returned at launch is final.
    for ((attempt=0; attempt<30; attempt++)); do
        tab=$(herdr-app ls | jq -c --arg space "$space_id" --arg terminal "$terminal" \
            '.spaces[] | select(.id == $space) | .tabs[1] | select(any(.terminals[]?; .terminal == $terminal and .app == "pi"))')
        if [[ -n $tab ]]; then
            if [[ $(jq -r '.name' <<< "$tab") != "$branch" ]]; then
                herdr-app do tab.rename --id "$(jq -r '.id' <<< "$tab")" --name "$branch" > /dev/null
            else
                printf 'Created %s at %s in the running Herdr window.\n' "$branch" "$folder"
                exit 0
            fi
        fi
        sleep 0.2
    done
    printf 'Could not verify the Pi tab for %s\n' "$folder" >&2
    exit 1
)
```

Report the branch, absolute path, and whether both tabs were created. On a
conflict or permission error, stop and explain it; never force checkout or
replace a path. If Herdr setup fails after Git succeeds, keep the worktree.
Inspect the existing workspace and tabs before retrying only the missing steps.
