-- Use Mason as package manager for LSP, DAP, linters, formatters.
-- https://github.com/mason-org/mason.nvim

return {
    {
        "mason-org/mason.nvim",
        cmd = "Mason",
        opts = {
            ensure_installed = {
                -- Java
                "jdtls", -- LSP
                "java-debug-adapter", -- DAP
                "java-test", -- DAP
                -- Lua
                "lua-language-server", -- LSP
                "stylua", -- formatter
                -- Python
                "debugpy", -- DAP
                "ruff", -- LSP & Formatter & Linter
                "basedpyright",
                -- Shell
                "bash-language-server", -- LSP
                "shfmt", -- formatter
                -- Rust
                "codelldb", -- debug for C, C++ & Rust
                "rust-analyzer",
                "bacon-ls",
                -- C / C++
                "clangd",
                -- Make
                "autotools-language-server",
                -- Latex
                "latexindent",
                "ltex-ls-plus",
                "texlab",
                -- R
                -- "r-languageserver",
                "air",
                -- Security
                "trivy",
                -- Formatting
                "prettierd", -- Markdown and many others
                -- Copilot / Sidekick
                "copilot-language-server",
            },
        },
        config = function(_, opts)
            require("mason").setup()
            local registry = require("mason-registry")
            local missing = vim.tbl_filter(function(tool)
                return not registry.is_installed(tool)
            end, opts.ensure_installed)
            if #missing == 0 then
                return
            end

            registry.refresh(vim.schedule_wrap(function(ok)
                if not ok then
                    vim.notify(
                        "Mason registry refresh failed. Run :MasonUpdate and restart Neovim.",
                        vim.log.levels.WARN
                    )
                    return
                end
                for _, tool in ipairs(missing) do
                    if not registry.is_installed(tool) then
                        local found, package = pcall(registry.get_package, tool)
                        if found then
                            package:install()
                        else
                            vim.notify("Mason package not found: " .. tool, vim.log.levels.WARN)
                        end
                    end
                end
            end))
        end,
    },
}
