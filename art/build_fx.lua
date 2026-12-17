-- Draws the platinum celebration's effect frames into platinum_fx.aseprite.
-- Every frame is keyed by hand below: shapes are flat, hard-edged and few, on
-- a 192x192 canvas shown at half size (96x96 CSS px), centred on the point the
-- artwork is drawn into: the chalice's diamond.
-- Run: aseprite -b --script-param out=platinum_fx.aseprite --script build_fx.lua
local W, H, G = 192, 192, 96
local WHITE = Color{r = 255, g = 255, b = 255, a = 255}
local PALE = Color{r = 233, g = 239, b = 245, a = 255}

local function fill(img, pts, color)
  local lo, hi = math.huge, -math.huge
  for _, p in ipairs(pts) do
    lo = math.min(lo, p[2]); hi = math.max(hi, p[2])
  end
  for y = math.max(0, math.floor(lo + G)), math.min(H - 1, math.ceil(hi + G)) do
    local yc = y + 0.5 - G
    local xs = {}
    for i = 1, #pts do
      local a, b = pts[i], pts[i % #pts + 1]
      if (a[2] <= yc and b[2] > yc) or (b[2] <= yc and a[2] > yc) then
        xs[#xs + 1] = a[1] + (yc - a[2]) / (b[2] - a[2]) * (b[1] - a[1])
      end
    end
    table.sort(xs)
    for i = 1, #xs - 1, 2 do
      for x = math.ceil(xs[i] + G - 0.5), math.ceil(xs[i + 1] + G - 0.5) - 1 do
        if x >= 0 and x < W then img:drawPixel(x, y, color) end
      end
    end
  end
end

-- A four-point star: arm lengths right, up, left, down and the waist between them.
local function star(img, x, y, right, up, left, down, waist, color)
  fill(img, {
    {x + right, y}, {x + waist, y - waist}, {x, y - up}, {x - waist, y - waist},
    {x - left, y}, {x - waist, y + waist}, {x, y + down}, {x + waist, y + waist},
  }, color)
end
local function dot(img, x, y, r, color)
  local pts = {}
  for k = 0, 23 do
    local a = k * math.pi / 12
    pts[#pts + 1] = {x + r * math.cos(a), y + r * math.sin(a)}
  end
  fill(img, pts, color)
end
local function rhombus(img, x, y, hw, hh, color)
  fill(img, {{x + hw, y}, {x, y - hh}, {x - hw, y}, {x, y + hh}}, color)
end
local TAGS = {
  -- A glint opens where the diamond will be, and stays as the artwork's way in.
  {name = "spark", frames = {
    {40, function(i) dot(i, 0, 0, 2.2, WHITE) end},
    {60, function(i) star(i, 0, 0, 13, 15, 12, 13, 2.2, WHITE) end},
    {50, function(i) star(i, 0, 0, 9, 10, 9, 9, 2, WHITE) end},
    {120, function(i) star(i, 0, 0, 6, 6, 6, 6, 1.8, WHITE) end},
  }},
  -- The artwork's white-hot tail arrives from the left and is crushed into the
  -- glint, which never goes out: it is what the chalice is cast from.
  {name = "impact", frames = {
    {40, function(i)
      fill(i, {{9, 0}, {3, -7}, {-14, -8}, {-58, -1.5}, {-58, 1.5}, {-14, 8}, {3, 7}}, WHITE)
      fill(i, {{-66, 0}, {-72, -2}, {-84, 0}, {-72, 2}}, PALE)
    end},
    {40, function(i) star(i, 0, 0, 34, 22, 50, 26, 6, WHITE) end},
    {40, function(i) star(i, 0, 0, 22, 20, 26, 20, 5, WHITE) end},
    {50, function(i)
      star(i, 0, 0, 14, 14, 14, 14, 3.2, WHITE)
      dot(i, 0, 0, 5, WHITE)
    end},
  }},
  -- One glint on the diamond's lit facet: the settle, and every few seconds after.
  {name = "twinkle", frames = {
    {50, function(i) star(i, -5, -7, 6, 7, 6, 6, 1.8, WHITE) end},
    {60, function(i) star(i, -5, -7, 15, 21, 14, 19, 2.4, WHITE) end},
    {80, function(i)
      star(i, -5, -7, 21, 31, 20, 27, 2, WHITE)
      fill(i, {{0, -12}, {-3.6, -8.4}, {-10, -2}, {-6.4, -5.6}}, WHITE)
      fill(i, {{-10, -12}, {-6.4, -8.4}, {0, -2}, {-3.6, -5.6}}, WHITE)
    end},
    {70, function(i) star(i, -5, -7, 13, 18, 12, 16, 2.2, WHITE) end},
    {60, function(i) star(i, -5, -7, 5, 6, 5, 5, 1.6, PALE) end},
  }},
  -- The burst: everything comes back out of the point at once.
  {name = "flash", frames = {
    {40, function(i)
      star(i, 0, 0, 90, 66, 90, 66, 13, WHITE)
      rhombus(i, 0, 0, 30, 36, WHITE)
    end},
    {40, function(i) star(i, 0, 0, 84, 52, 84, 52, 7, WHITE) end},
    {50, function(i) star(i, 0, 0, 56, 32, 56, 32, 4, PALE) end},
  }},
}

local spr = Sprite(W, H, ColorMode.RGB)
local layer = spr.layers[1]
layer.name = "fx"
-- Frame 1 stays empty: the frame the sprite rests on.
spr.frames[1].duration = 0.1
local n = 1
local ranges = {}
for _, tag in ipairs(TAGS) do
  local first = n + 1
  for _, f in ipairs(tag.frames) do
    n = n + 1
    spr:newEmptyFrame(n)
    local img = Image(W, H, ColorMode.RGB)
    f[2](img)
    spr:newCel(layer, spr.frames[n], img, Point(0, 0))
    spr.frames[n].duration = f[1] / 1000
  end
  ranges[#ranges + 1] = {tag.name, first, n}
end
for _, r in ipairs(ranges) do
  local tag = spr:newTag(r[2], r[3])
  tag.name = r[1]
end
-- A hidden guide for anyone editing by hand: the centre, the diamond's
-- footprint at hero size and the radius the frames must stay inside.
local guide = spr:newLayer()
guide.name = "guide"
local g = Image(W, H, ColorMode.RGB)
local RED = Color{r = 255, g = 60, b = 90, a = 150}
for k = 0, 359 do
  local a = math.rad(k)
  g:drawPixel(math.floor(G + 90 * math.cos(a)), math.floor(G + 90 * math.sin(a)), RED)
end
for d = -8, 8 do g:drawPixel(G + d, G, RED); g:drawPixel(G, G + d, RED) end
for d = 0, 16 do
  g:drawPixel(G - 16 + d, G - math.floor(d * 20 / 16), RED); g:drawPixel(G + d, G - 20 + math.floor(d * 20 / 16), RED)
  g:drawPixel(G - 16 + d, G + math.floor(d * 20 / 16), RED); g:drawPixel(G + d, G + 20 - math.floor(d * 20 / 16), RED)
end
for f = 1, #spr.frames do spr:newCel(guide, spr.frames[f], g, Point(0, 0)) end
guide.isVisible = false
local pal = Palette(3)
pal:setColor(0, Color{r = 0, g = 0, b = 0, a = 0})
pal:setColor(1, WHITE); pal:setColor(2, PALE)
spr:setPalette(pal)
spr:saveAs(app.params["out"])
print("frames", #spr.frames)
