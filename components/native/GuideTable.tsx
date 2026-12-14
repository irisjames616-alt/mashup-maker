// Shared table renderer for guide sections: one markup for every guide page.
export default function GuideTable({
  table,
}: {
  table: {
    caption?: string;
    columns: string[];
    rows: { cells: string[] }[];
  };
}) {
  return (
    <div className="mm-doc-table">
      <table>
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((col) => (
              <th key={col} scope="col">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i}>
              {row.cells.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
