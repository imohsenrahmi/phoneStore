#!/bin/bash
# Generate 8 distinct product images with a unified studio style (green identity of /shop).
set -u
OUT="/home/z/my-project/workspace/afshar-next/public/images/products"
RAW="/tmp/prodgen"
mkdir -p "$OUT" "$RAW"

STYLE="professional e-commerce product photography, single product centered on a soft pastel mint-green studio backdrop, soft diffused lighting, gentle realistic shadow, ultra sharp focus, high quality, photorealistic, no text, no watermark, no logo text"

gen() {
  local file="$1"; shift
  local prompt="$1"; shift
  if [ -s "$RAW/$file.png" ]; then echo "skip $file"; return 0; fi
  z-ai image -p "$prompt, $STYLE" -o "$RAW/$file.png" -s 1024x1024 >/dev/null 2>&1 \
    && echo "OK $file" || echo "FAIL $file"
}

case "$1" in
  a)
    gen "phone-samsung-a55" "modern slim smartphone standing upright slightly angled, matte dark navy-blue back panel with three vertically stacked camera lenses, sleek aluminum frame"
    gen "phone-iphone-15-pro" "premium flagship smartphone in brushed titanium finish, angled back view showing large triple camera module with raised lenses"
    gen "phone-redmi-note13" "modern mid-range smartphone standing upright, glossy gradient green back panel with large circular camera module, thin bezels"
    gen "acc-airpods" "white wireless earbuds resting beside their open white charging case, glossy plastic finish"
    ;;
  b)
    gen "acc-powerbank-20k" "slim matte black power bank with small LED charge indicator lights and USB ports, a short coiled braided USB-C cable lying next to it"
    gen "acc-silicone-case" "soft silicone smartphone case in sage green color, standing upright showing smooth matte texture and inner microfiber lining"
    gen "acc-charger-65w" "compact white GaN fast wall charger cube with two USB-C ports and one USB-A port, folded prongs"
    gen "acc-smartwatch-fit" "fitness smartwatch with rectangular AMOLED screen showing colorful activity rings, black fluoroelastomer sport band, slight three-quarter angle"
    ;;
  *)
    echo "usage: $0 a|b"; exit 1 ;;
esac
