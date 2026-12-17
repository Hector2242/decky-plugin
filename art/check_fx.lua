-- Run by export.mjs: animations rest on the sprite's first frame, so it has to
-- stay empty (hidden guide layers are not exported).
local sprite = app.open(app.params["file"])
for _, cel in ipairs(sprite.cels) do
  if cel.frameNumber == 1 and cel.layer.isVisible and not cel.image:isEmpty() then
    error("frame 1 of " .. app.params["file"] .. " must stay empty: animations rest on it")
  end
end
