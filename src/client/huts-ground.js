// The ground of the Teren Bractw at any height, out of the accepted glade
// (art/brotherhoods-huts/ground-*.png): its bands laid one under another and
// joined along the line where they differ least, so no seam is seen and the
// place can grow with its huts. Drawn once for a plan and kept.

const OVERLAP = 26;

// Two pictures of one width joined over `overlap` rows: from the left edge
// to the right the seam steps where the two are most alike (the cheapest
// path through the squares of their differences).
export function joined(upper, lower, overlap = OVERLAP) {
  const { width } = upper;
  const stride = width * 4;
  const top = upper.height - overlap;
  const cost = new Float64Array(overlap * width);
  const from = new Int8Array(overlap * width);
  for (let x = 0; x < width; x += 1) {
    for (let y = 0; y < overlap; y += 1) {
      const a = (top + y) * stride + x * 4;
      const b = y * stride + x * 4;
      let own = 0;
      for (let c = 0; c < 3; c += 1) own += (upper.data[a + c] - lower.data[b + c]) ** 2;
      let best = 0;
      let step = 0;
      if (x > 0) {
        best = Infinity;
        for (let s = -2; s <= 2; s += 1) {
          if (y + s < 0 || y + s >= overlap) continue;
          const before = cost[(y + s) * width + x - 1];
          if (before < best) {
            best = before;
            step = s;
          }
        }
      }
      cost[y * width + x] = own + best;
      from[y * width + x] = step;
    }
  }
  let row = 0;
  for (let y = 1; y < overlap; y += 1) if (cost[y * width + width - 1] < cost[row * width + width - 1]) row = y;
  const seam = new Int16Array(width);
  for (let x = width - 1; x >= 0; x -= 1) {
    seam[x] = row;
    row += from[row * width + x];
  }
  const height = upper.height + lower.height - overlap;
  const data = new Uint8ClampedArray(width * height * 4);
  data.set(upper.data.subarray(0, top * stride));
  for (let y = 0; y < overlap; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const source = y < seam[x] ? upper.data : lower.data;
      const at = (y < seam[x] ? top + y : y) * stride + x * 4;
      for (let c = 0; c < 4; c += 1) data[(top + y) * stride + x * 4 + c] = source[at + c];
    }
  }
  data.set(lower.data.subarray(overlap * stride), upper.height * stride);
  return { width, height, data };
}

const cut = (picture, height) => ({ width: picture.width, height, data: picture.data.subarray(0, height * picture.width * 4) });

// `picture` grown to `height` with the plain band.
function grown(picture, plain, height) {
  let result = picture;
  while (result.height < height) {
    const need = height - result.height;
    const take = need + OVERLAP >= plain.height ? plain.height : need + OVERLAP;
    result = joined(result, cut(plain, take));
  }
  return result.height > height ? cut(result, height) : result;
}

// The ground for a plan (huts-plan.js): on a phone the wood at the top, the
// paths' ring round the oak and the wood's edge at the bottom, on the wide
// board the wood and the grass.
export function groundOf(plan, { top, plain, ring = null, end = null }) {
  if (plan.wide) return grown(top, plain, plan.height);
  // The ring lies 75 rows into its band, and round the oak 127 rows under
  // the crown's top.
  let ground = grown(top, plain, plan.oak.y + 127 - 75 + OVERLAP);
  ground = joined(ground, ring);
  const till = plan.height - end.height + OVERLAP;
  ground = ground.height < till ? grown(ground, plain, till) : cut(ground, till);
  return joined(ground, end);
}
