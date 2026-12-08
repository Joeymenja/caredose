import { describe, it, expect } from "vitest";
import { ndcFromBarcode, sameNdc } from "@/lib/ndc";

describe("med card barcodes", () => {
  it("reads the NDC from a UPC-A barcode", () => {
    expect(ndcFromBarcode("300093721010")).toBe("0009372101");
  });
  it("reads the NDC from a GS1 DataMatrix with lot and expiry", () => {
    expect(ndcFromBarcode("(01)00300093721015(17)271231(10)AB123")).toBe("0009372101");
    expect(ndcFromBarcode("0100300093721015172712311" + "0AB123")).toBe("0009372101");
  });
  it("matches a 10-digit package NDC to the 11-digit pharmacy form", () => {
    expect(sameNdc("00093721010", "0093721010")).toBe(true); // 4-4-2 padded
    expect(sameNdc("68180051201", "6818051201")).toBe(true); // 5-3-2 padded
    expect(sameNdc("68180051201", "5918051201")).toBe(false); // different drug
  });
  it("rejects junk", () => {
    expect(ndcFromBarcode("hello")).toBeNull();
  });
});
