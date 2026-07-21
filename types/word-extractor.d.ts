declare module "word-extractor" {
  interface WordDocument {
    getBody: () => string;
    getHeaders: () => string;
    getFooters: () => string;
  }

  class WordExtractor {
    extract(source: Buffer | string): Promise<WordDocument>;
  }

  export default WordExtractor;
}
