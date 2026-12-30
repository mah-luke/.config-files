FROM ghcr.io/archlinux/archlinux:latest

RUN pacman -Syu --noconfirm --needed \
        base-devel curl fd git lua neovim nodejs python-pynvim ripgrep \
        shellcheck shfmt stow stylua sudo tree-sitter-cli unzip yarn zsh \
    && find /var/cache/pacman/pkg -type f -delete \
    && useradd --user-group --shell /bin/bash dev \
    && install -d -m 0755 -o dev -g dev /home/dev /opt/dotfiles \
    && install -m 0440 /dev/null /etc/sudoers.d/dev \
    && printf '%s\n' 'dev ALL=(ALL) NOPASSWD: ALL' > /etc/sudoers.d/dev \
    && visudo -cf /etc/sudoers.d/dev

WORKDIR /opt/dotfiles
COPY --chown=dev:dev .stow-local-ignore ./
COPY --chown=dev:dev home/ ./home/

ENV HOME=/home/dev
USER dev
RUN stow --no-folding --target="$HOME" home

CMD ["/bin/bash"]
