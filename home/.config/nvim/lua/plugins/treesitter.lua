local function map_textobjects(buf, lang)
    local select = require("nvim-treesitter-textobjects.select")
    local move = require("nvim-treesitter-textobjects.move")
    local swap = require("nvim-treesitter-textobjects.swap")

    local function map(mode, lhs, action, capture, desc, query_group)
        vim.keymap.set(mode, lhs, function()
            action(capture, query_group or "textobjects")
        end, { buffer = buf, desc = desc })
    end

    local select_modes = { "x", "o" }
    map(select_modes, "af", select.select_textobject, "@function.outer", "Select around function")
    map(select_modes, "if", select.select_textobject, "@function.inner", "Select inside function")
    map(select_modes, "ac", select.select_textobject, "@class.outer", "Select around class")
    map(select_modes, "ic", select.select_textobject, "@class.inner", "Select inside class")

    local move_modes = { "n", "x", "o" }
    map(move_modes, "]p", move.goto_next_start, "@parameter.inner", "Jump to next parameter")
    map(move_modes, "[p", move.goto_previous_start, "@parameter.inner", "Jump to previous parameter")
    map(move_modes, "]f", move.goto_next_start, "@function.outer", "Jump to next function start")
    map(move_modes, "[f", move.goto_previous_start, "@function.outer", "Jump to previous function start")
    map(move_modes, "]F", move.goto_next_end, "@function.outer", "Jump to next function end")
    map(move_modes, "[F", move.goto_previous_end, "@function.outer", "Jump to previous function end")
    map(move_modes, "]c", move.goto_next_start, "@class.outer", "Jump to next class start")
    map(move_modes, "[c", move.goto_previous_start, "@class.outer", "Jump to previous class start")
    map(move_modes, "]C", move.goto_next_end, "@class.outer", "Jump to next class end")
    map(move_modes, "[C", move.goto_previous_end, "@class.outer", "Jump to previous class end")
    if lang == "markdown" then
        map(move_modes, "]b", move.goto_next_start, "@code_cell.outer", "Jump to next code block", "code_cells")
        map(move_modes, "[b", move.goto_previous_start, "@code_cell.outer", "Jump to previous code block", "code_cells")
    end

    map("n", "<leader>spn", swap.swap_next, "@parameter.inner", "Swap parameter next")
    map("n", "<leader>spp", swap.swap_previous, "@parameter.inner", "Swap parameter previous")
    map("n", "<leader>sfn", swap.swap_next, "@function.outer", "Swap function next")
    map("n", "<leader>sfp", swap.swap_previous, "@function.outer", "Swap function previous")
    map("n", "<leader>scn", swap.swap_next, "@class.outer", "Swap class next")
    map("n", "<leader>scp", swap.swap_previous, "@class.outer", "Swap class previous")
end

return {
    {
        "nvim-treesitter/nvim-treesitter",
        branch = "main",
        lazy = false,
        build = ":TSUpdate",
        dependencies = {
            { "nvim-treesitter/nvim-treesitter-context", config = true },
            { "nvim-treesitter/nvim-treesitter-textobjects", branch = "main" },
        },
        config = function()
            require("nvim-treesitter").setup({
                install_dir = vim.fn.stdpath("data") .. "/treesitter",
            })
            require("nvim-treesitter-textobjects").setup({
                select = { lookahead = true },
                move = { set_jumps = true },
            })
            vim.treesitter.language.register("markdown", { "quarto", "rmd" })

            vim.api.nvim_create_autocmd("FileType", {
                group = vim.api.nvim_create_augroup("user_treesitter", { clear = true }),
                callback = function(event)
                    local lang = vim.treesitter.language.get_lang(event.match)
                    if not lang or not vim.treesitter.language.add(lang) then
                        return
                    end
                    if lang ~= "latex" then
                        vim.treesitter.start(event.buf, lang)
                    end
                    map_textobjects(event.buf, lang)
                end,
            })
        end,
    },
}
