#!/usr/bin/env bash
set -euo pipefail

# Install the x64 fork once. Future updates are handled by the executable itself.
repo=IgorEvgenievichChebotar/opencode
[[ $(uname -s) == Linux && $(uname -m) == x86_64 ]] && grep -qw avx2 /proc/cpuinfo || {
  echo 'This release requires Linux x86-64 with AVX2.' >&2
  exit 1
}
target=${1:-$(type -P opencode || printf '%s' "$HOME/.local/bin/opencode")}
target=$(realpath -m -- "$target")
dir=$(dirname -- "$target")
mkdir -p -- "$dir"
if [[ -e "$target" ]] && [[ ! -f "$target" || $(od -An -tx1 -N4 "$target" | tr -d ' \n') != 7f454c46 ]]; then
  echo "The command resolves to a launcher. Pass the path of its OpenCode ELF executable." >&2
  exit 1
fi
if [[ ! -w "$dir" ]]; then echo "Choose a user-writable executable path as the first argument." >&2; exit 1; fi
tmp=$(mktemp -d "$dir/.opencode-install.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
tag=$(curl --retry 3 -fsSL "https://api.github.com/repos/$repo/releases/latest" | python3 -c 'import json,sys;print(json.load(sys.stdin)["tag_name"])')
[[ $tag =~ ^v[0-9]+\.[0-9]+\.[0-9]+-question\.[0-9]+$ ]]
asset=opencode-linux-x64.tar.gz
base="https://github.com/$repo/releases/download/$tag"
cd "$tmp"
curl --retry 3 -fsSLO "$base/$asset"
curl --retry 3 -fsSL "$base/SHA256SUMS" | awk -v file="$asset" '$2 == file' | sha256sum --strict -c -
tar -xzf "$asset" opencode
[[ $(./opencode --version) == "opencode $tag" ]]
if [[ -f "$target" ]]; then
  backup="$target.before-question-$(sha256sum "$target" | cut -c1-12)"
  [[ -f "$backup" ]] || ln -- "$target" "$backup"
fi
mv -fT -- opencode "$target"
echo "Installed $tag at $target. Reopen OpenCode and use /update or opencode upgrade."
if [[ $(realpath -m -- "$(type -P opencode || echo /dev/null)") != "$target" ]]; then
  echo "Add $dir before other OpenCode installations in your PATH."
fi
