import pdfMake from "pdfmake/build/pdfmake.min.js";
import fonts from "pdfmake/build/vfs_fonts.js";
import { documents } from "./deliverables.js";

pdfMake.addVirtualFileSystem(fonts);
const accent = "#B94425",
  muted = "#686762",
  ink = "#20201E";
const rule = {
  canvas: [
    {
      type: "line",
      x1: 0,
      y1: 0,
      x2: 491,
      y2: 0,
      lineWidth: 0.7,
      lineColor: "#DEDCD5",
    },
  ],
};
function lineBlock(value, questionnaire) {
  const text = value.replace(/[–—]/g, "-").replace(/\t/g, "    ");
  if (questionnaire && /^\d+\./.test(text))
    return {
      unbreakable: text.length < 900,
      stack: [
        { text, margin: [0, 4, 0, 20] },
        rule,
        { text: " ", fontSize: 6 },
      ],
    };
  const ref = text.match(/^(REQ-\d+) +(.+)$/);
  return {
    text: ref
      ? [{ text: ref[1] + "    ", color: accent, bold: true }, ref[2]]
      : text,
    margin: [0, 0, 0, 6],
  };
}
export async function createPDF({ title, kind, sections }) {
  const type = documents[kind];
  const content = [
    {
      text: type.toUpperCase(),
      color: accent,
      bold: true,
      fontSize: 10,
      characterSpacing: 1.1,
    },
    {
      text: title,
      bold: true,
      fontSize: 27,
      margin: [0, 4, 0, 10],
      lineHeight: 1.1,
    },
    rule,
  ];
  for (const { heading, lines } of sections) {
    const label = {
      text: heading,
      fontSize: 15,
      bold: true,
      margin: [0, 14, 0, 6],
    };
    const blocks = lines.map((line) =>
      lineBlock(line, kind === "questionnaire"),
    );
    if (lines[0].length < 650)
      content.push({ unbreakable: true, stack: [label, blocks.shift()] });
    else content.push(label);
    content.push(...blocks);
  }
  return pdfMake
    .createPdf({
      info: { title: title + " - " + type, creator: "BriefReady" },
      pageSize: "A4",
      pageMargins: [52, 69, 52, 62],
      defaultStyle: {
        font: "Roboto",
        fontSize: 10.5,
        lineHeight: 1.35,
        color: ink,
      },
      header: {
        columns: [
          { text: "BriefReady", color: ink, bold: true, fontSize: 13 },
          { text: type, alignment: "right", color: muted, fontSize: 9 },
        ],
        margin: [52, 28, 52, 0],
      },
      footer: (page, total) => ({
        margin: [52, 0, 52, 0],
        stack: [
          rule,
          {
            columns: [
              { text: "Project review", color: muted },
              { text: page + " / " + total, alignment: "right" },
            ],
            fontSize: 9,
            margin: [0, 9, 0, 0],
          },
        ],
      }),
      content,
    })
    .getBlob();
}
