-- Create automatic commands
-- See `:help autocmd`

local function augroup(name)
    return vim.api.nvim_create_augroup("user_" .. name, { clear = true })
end

vim.api.nvim_create_autocmd("BufWritePre", {
    group = augroup("delete_trailing_whitespace"),
    pattern = "*",
    callback = function(event)
        local ft = vim.bo[event.buf].filetype
        if ft == "markdown" or ft == "quarto" or ft == "rmd" then
            return
        end
        vim.cmd([[%s/\v\s+$//e]])
    end,
})
