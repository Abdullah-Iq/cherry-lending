import { pipeline } from '@huggingface/transformers';

// all-MiniLM-L6-v2 turns text into 384 numbers that capture its meaning. It
// runs inside this server, so it is free and needs no API key. The model
// (about 25 MB) downloads once, on first use.
let extractor;
const load = () => (extractor ??= pipeline('feature-extraction', 'Xenova/all-MiniLM-L6-v2', { dtype: 'q8' })
  .catch((err) => { extractor = undefined; throw err; }));

export async function embed(text) {
  const model = await load();
  const output = await model(text.slice(0, 2000), { pooling: 'mean', normalize: true });
  return Array.from(output.data);
}
export const bookText = (b) => `${b.title} by ${b.author}. Category: ${b.categoryName}. ${b.descriptionText}`;
