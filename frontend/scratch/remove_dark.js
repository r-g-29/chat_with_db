const fs = require('fs');
const path = 'app/page.tsx';
let content = fs.readFileSync(path, 'utf8');

const startIdx = content.indexOf('{/* Simulated Interactive Mockup Area');
const endIdx = content.indexOf('{/* Feature Section */}');

if (startIdx !== -1 && endIdx !== -1) {
  let section = content.substring(startIdx, endIdx);
  
  const regexes = [
    /dark:bg-\[#[A-Fa-f0-9]+\](?:\/\d+)?/g,
    /dark:border-\[#[A-Fa-f0-9]+\](?:\/\d+)?/g,
    /dark:hover:bg-\[#[A-Fa-f0-9]+\](?:\/\d+)?/g,
    /dark:border-gray-\d+(?:\/\d+)?/g,
    /dark:text-(gray|indigo|white)-\d+/g,
    /dark:text-white/g,
    /dark:hover:text-white/g,
    /dark:bg-gray-\d+/g,
    /dark:hover:bg-[#1A1D28]/g,
    /dark:hover:bg-[#232838]/g,
    /dark:hover:bg-\[#[A-Fa-f0-9]+\](?:\/\d+)?/g,
    /dark:bg-\[#161922\]/g,
  ];
  
  regexes.forEach(regex => {
    section = section.replace(regex, '');
  });
  
  // Clean up multiple spaces
  section = section.replace(/\s{2,}/g, ' ');
  
  // Fix any spaces before closing quotes or brackets
  section = section.replace(/\s+"/g, '"');
  
  content = content.substring(0, startIdx) + section + content.substring(endIdx);
  fs.writeFileSync(path, content);
  console.log('Successfully stripped hardcoded dark classes');
} else {
  console.log('Could not find section');
}
