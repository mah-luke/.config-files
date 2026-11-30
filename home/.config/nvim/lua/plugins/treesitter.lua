local parsers = {
    "bash",
    "comment",
    "diff",
    "git_rebase",
    "gitcommit",
    "gitignore",
    "java",
    "json",
    "latex",
    "lua",
    "markdown",
    "markdown_inline",
    "python",
    "query",
    "regex",
    "vim",
    "vimdoc",
    "yaml",
    "rust",
    "ron",
}

local function map_textobjects(buf)
    local function map(modes, key, module, action, capture, desc)
        vim.keymap.set(modes, key, function()
            require("nvim-treesitter-textobjects." .. module)[action](capture, "textobjects")
        end, { buffer = buf, desc = desc })
    end

    for _, item in ipairs({
        { "p", "@parameter.inner", "parameter" },
        { "f", "@function.outer", "function" },
        { "c", "@class.outer", "class" },
        { "b", "@code_cell.inner", "code cell" },
    }) do
        local key, capture, name = unpack(item)
        local modes = { "n", "x", "o" }
        map(modes, "]" .. key, "move", "goto_next_start", capture, "Jump to next " .. name)
        map(modes, "[" .. key, "move", "goto_previous_start", capture, "Jump to previous " .. name)
        if key ~= "b" then
            map(modes, "]" .. key:upper(), "move", "goto_next_end", capture, "Jump to next " .. name .. " end")
            map(modes, "[" .. key:upper(), "move", "goto_previous_end", capture, "Jump to previous " .. name .. " end")
        end
    end

    for key, capture in pairs({
        af = "@function.outer",
        ["if"] = "@function.inner",
        ac = "@class.outer",
        ic = "@class.inner",
    }) do
        map({ "x", "o" }, key, "select", "select_textobject", capture, "Select " .. capture)
    end

    for _, item in ipairs({
        { "p", "@parameter.inner", "parameter" },
        { "f", "@function.outer", "function" },
        { "c", "@class.outer", "class" },
    }) do
        local key, capture, name = unpack(item)
        map("n", "<leader>s" .. key .. "n", "swap", "swap_next", capture, "Swap with next " .. name)
        map("n", "<leader>s" .. key .. "p", "swap", "swap_previous", capture, "Swap with previous " .. name)
    end

    vim.keymap.set("n", "gnn", function()
        vim.treesitter.select("parent")
    end, { buffer = buf, desc = "Start Tree-sitter node selection" })
    vim.keymap.set("x", "grn", "an", { buffer = buf, remap = true, desc = "Select parent Tree-sitter node" })
    vim.keymap.set("x", "grm", "in", { buffer = buf, remap = true, desc = "Select child Tree-sitter node" })
end

return {
    {
        "nvim-treesitter/nvim-treesitter",
        branch = "main",
        lazy = false,
        build = ":TSUpdate",
        dependencies = {
            { "nvim-treesitter/nvim-treesitter-context", config = true },
            {
                "nvim-treesitter/nvim-treesitter-textobjects",
                branch = "main",
                main = "nvim-treesitter-textobjects",
                opts = { move = { set_jumps = true }, select = { lookahead = true } },
            },
        },
        config = function()
            local ts = require("nvim-treesitter")
            local available, requested = {}, {}
            for _, lang in ipairs(ts.get_available()) do
                available[lang] = true
            end
            for _, lang in ipairs(ts.get_installed()) do
                requested[lang] = true
            end

            local function attach(buf)
                local lang = vim.treesitter.language.get_lang(vim.bo[buf].filetype)
                if lang and vim.treesitter.language.add(lang) then
                    if lang ~= "latex" then
                        vim.treesitter.start(buf, lang)
                    end
                    map_textobjects(buf)
                end
            end

            local function install(languages)
                if vim.fn.executable("tree-sitter") == 0 then
                    return
                end

                languages = vim.tbl_filter(function(lang)
                    return available[lang] and not requested[lang]
                end, languages)
                if #languages == 0 then
                    return
                end

                for _, lang in ipairs(languages) do
                    requested[lang] = true
                end
                ts.install(languages):await(vim.schedule_wrap(function()
                    for _, buf in ipairs(vim.api.nvim_list_bufs()) do
                        if vim.api.nvim_buf_is_loaded(buf) then
                            attach(buf)
                        end
                    end
                end))
            end

            vim.api.nvim_create_autocmd("FileType", {
                group = vim.api.nvim_create_augroup("UserTreesitter", { clear = true }),
                callback = function(event)
                    attach(event.buf)
                    local lang = vim.treesitter.language.get_lang(event.match)
                    if lang then
                        install({ lang })
                    end
                end,
            })
            install(parsers)
        end,
    },
}
