import csvParser from "csv-parser";
import { Readable } from "stream";

async function testCSV() {
  const csvData = "col0,col1,col2\nval0,val1,val2";
  const stream = Readable.from([csvData]);
  const parser = stream.pipe(csvParser({ headers: false }));
  
  for await (const row of parser) {
    console.log("Row keys:", Object.keys(row));
    console.log("Row[0]:", row[0]);
    console.log("Row['0']:", row["0"]);
  }
}

testCSV();
