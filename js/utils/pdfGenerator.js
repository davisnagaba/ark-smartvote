import { formatDateTime } from './helpers.js';

export function generateElectionPDF(election, report) {
  if (!window.jspdf?.jsPDF) throw new Error('jsPDF failed to load. Check your internet connection.');
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  let y = 16;

  doc.setFillColor(24, 90, 188);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('Ark SmartVote Election Report', 14, 17);

  y = 38;
  doc.setTextColor(20, 30, 45);
  doc.setFontSize(12);
  doc.text(`Election: ${election.title}`, 14, y); y += 7;
  doc.text(`Generated: ${formatDateTime(new Date().toISOString())}`, 14, y); y += 7;
  doc.text(`Turnout: ${report.turnout.voted}/${report.turnout.registered} (${report.turnout.percent}%)`, 14, y); y += 12;

  report.results.forEach(result => {
    const rows = [...result.rows].sort((a, b) => b.votes - a.votes);
    if (y > 252) { doc.addPage(); y = 16; }
    doc.setFillColor(238, 243, 249);
    doc.rect(14, y - 5, 182, 9, 'F');
    doc.setTextColor(24, 90, 188);
    doc.setFontSize(13);
    doc.text(result.position.title, 17, y + 1);
    y += 10;

    rows.forEach((row, index) => {
      if (y > 272) { doc.addPage(); y = 16; }
      const isWinner = result.winner?.candidate?.id === row.candidate.id && row.votes > 0;
      if (isWinner) {
        doc.setFillColor(236, 253, 245);
        doc.rect(16, y - 5, 178, 8, 'F');
        doc.setTextColor(4, 120, 87);
      } else {
        doc.setTextColor(20, 30, 45);
      }
      doc.setFontSize(10);
      doc.text(`#${index + 1}`, 18, y);
      doc.text(row.candidate.fullName, 34, y);
      doc.text(`${row.votes} vote${row.votes === 1 ? '' : 's'}`, 158, y);
      if (isWinner) doc.text('Winner', 178, y);
      y += 7;
    });
    y += 5;
  });
  doc.save(`Ark-SmartVote-${election.title || 'report'}.pdf`.replace(/[^a-z0-9.-]+/gi, '-'));
}
