const icons={
  time:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  play:'<path d="M7 4.5L20 12 7 19.5Z" fill="currentColor" stroke-width="1"/>',
  pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  restart:'<path d="M4 4v6h6M4.3 9.7A8 8 0 1 1 5 17"/>',
  back:'<path d="M4 8l4-5M4 8l6 1M4 8a9 9 0 1 1-.2 7"/><path d="M14.5 8.5h-4V12h2a2 2 0 1 1-1.8 3"/>',
  forward:'<path d="M20 8l-4-5M20 8l-6 1M20 8a9 9 0 1 0 .2 7"/><path d="M14.5 8.5h-4V12h2a2 2 0 1 1-1.8 3"/>',
  go:'<path d="M19 5v9H5m5-5-5 5 5 5"/>',
  full:'<path d="M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5"/>',
  area:'<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M3 9h18M3 15h18M9 3v18m6-18v18"/>',
  path:'<path d="M6 18h11a4 4 0 0 0 0-8H8a3 3 0 0 1 0-6h8M14 1l3 3-3 3"/><circle cx="4.5" cy="18" r="2"/>',
  target:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4"/>',
  shield:'<path d="M12 21c6-3 8-6 8-10V5l-8-3-8 3v6c0 4 2 7 8 10Z"/><path d="m8.5 11.5 2.5 2.4 4.8-5"/>',
  person:'<path d="M5 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2"/><circle cx="12" cy="6.5" r="4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.2"/>',
  dp:'<path d="m13.8 2-10 12h6.9L10 22l10-13h-7Z"/>',
  flag:'<path d="M5 3v18M5 5c5-6 9 4 15-1v10c-6 5-10-5-15 1"/>',
  tune:'<path d="M4 7h8m5 0h3M4 17h3m5 0h8"/><circle cx="14.5" cy="7" r="2.5"/><circle cx="9.5" cy="17" r="2.5"/>',
  copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
  file:'<path d="M14 3H5v18h14V8ZM14 3v5h5"/><path d="m10 11 5 3-5 3Z"/>',
  close:'<path d="M5 5l14 14m0-14L5 19"/>'
};
function glyph(name){
  return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+icons[name]+'</svg>';
}
