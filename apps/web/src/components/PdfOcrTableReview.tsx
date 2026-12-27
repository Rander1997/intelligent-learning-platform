"use client";

import type { PdfOcrTableCandidate } from "../lib/pdf-ocr-table";

type Props = {
  candidates: PdfOcrTableCandidate[];
  pageNumber: number;
};

/**
 * Displays geometry-only OCR table hypotheses for visual review.
 * This component never upgrades a candidate to verified document content.
 */
export default function PdfOcrTableReview({ candidates, pageNumber }: Props) {
  if (!candidates.length) return null;

  return (
    <section className="pdf-ocr-table-review" aria-label="مراجعة الجداول المحتملة">
      <div className="pdf-ocr-table-review-heading">
        <div>
          <strong>جداول محتملة في الصفحة {pageNumber}</strong>
          <small>{candidates.length} مرشح · لم يتم اعتمادها بعد</small>
        </div>
        <span>تحتاج إلى مراجعة بصرية</span>
      </div>
      <p>
        اكتشف النظام أنماطاً متكررة في مواقع الكلمات، وليس جدولاً مؤكداً.
        قارن كل خلية بصورة الصفحة قبل استخدام المعلومات في المذاكرة أو الإجابات.
      </p>
      {candidates.map((candidate, candidateIndex) => (
        <div className="pdf-ocr-table-candidate" key={`candidate-${candidateIndex}`}>
          <div className="pdf-ocr-table-meta">
            <span>{candidate.rowCount} صفوف</span>
            <span>{candidate.columnCount} أعمدة محتملة</span>
            <span>{candidate.direction === "rtl" ? "ترتيب عربي" : "ترتيب لاتيني"}</span>
          </div>
          <div className="pdf-ocr-table-scroll" role="region" aria-label={`معاينة الجدول المحتمل ${candidateIndex + 1}`} tabIndex={0}>
            <table>
              <thead>
                <tr>
                  <th scope="col">الصف</th>
                  {Array.from({ length: candidate.columnCount }, (_, columnIndex) => (
                    <th scope="col" key={columnIndex}>عمود {columnIndex + 1}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: candidate.rowCount }, (_, rowIndex) => (
                  <tr key={rowIndex}>
                    <th scope="row">{rowIndex + 1}</th>
                    {Array.from({ length: candidate.columnCount }, (_, columnIndex) => {
                      const cell = candidate.cells.find((item) =>
                        item.rowIndex === rowIndex && item.columnIndex === columnIndex);
                      return (
                        <td key={columnIndex} dir={cell?.direction ?? candidate.direction}>
                          {cell?.text ?? <span className="pdf-ocr-table-empty" aria-label="لا توجد خلية مكتشفة">—</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="pdf-ocr-table-warnings">
            {candidate.warnings.map((warning, warningIndex) => (
              <li key={warningIndex}>{warning}</li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
