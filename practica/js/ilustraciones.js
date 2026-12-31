export function ilustracion(i){
let rim='<ellipse cx="22" cy="24" rx="10" ry="13" fill="#fff"/><ellipse cx="22" cy="24" rx="6" ry="8" fill="#c3d4db"/><ellipse cx="22" cy="24" rx="2" ry="3" fill="#073247"/>'
let tire='<path fill="#9bb3be" d="M22 6H34a15 18 0 0 1 0 36H22z"/><path d="M29 7l5 4m1-4 5 4m-3 5 6-2m-4 8 8-2m-8 9 8-2m-10 9 8-3m-13 8 8-3"/><ellipse cx="22" cy="24" rx="15" ry="18" fill="#e4edf0"/>'+rim
let patch=i>=1&&i<=3, size=6+i*2
return '<svg aria-hidden="true" width="61" height="48" viewBox="0 0 64 48" fill="none" stroke="#113e52" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="32" cy="43" rx="26" ry="2.6" fill="#dae4e9" stroke="none"/>'+(patch?'<g transform="scale(.86) translate(0 3)">'+tire+'</g><g transform="translate(44 28) rotate(-24)"><rect x="-'+size+'" y="-'+size+'" width="'+2*size+'" height="'+2*size+'" rx="4" fill="#ff7929"/><circle r="'+(size-3)+'" fill="#fff1de"/><path d="M-3 0h6M0-3v6"/></g>':[
tire+'<g transform="translate(49 10) rotate(32)"><path d="M0 0v24m-3-6 3 6 3-6" stroke-width="3"/><rect x="-10" y="-4" width="20" height="8" rx="3" fill="#ff7826"/></g>','','','',
'<ellipse cx="29" cy="24" rx="21" ry="17" fill="#a7bdc7" transform="rotate(-29 29 24)"/><ellipse cx="29" cy="24" rx="14" ry="10" fill="white" transform="rotate(-29 29 24)"/><path d="M40 34l10 9 4-4-11-8z" fill="#ff7929"/>',
tire+'<path d="M45 17c1 9-12 12-10 21 3 10 24 8 21-6l-3-7-3 6z" fill="#ff7929"/><path d="M45 34q-7 8 1 8t-1-8" fill="white" stroke="none"/>',
'<path d="M29 31c0 20 24 10 24-4V12m-3 0h6v6h-6z"/><circle cx="25" cy="19" r="16" fill="#e4edf0"/><circle cx="25" cy="19" r="12" fill="white"/><path d="M25 7v3m-12 9h3m18 0h3M16 11l2 2m7 6 7-7" stroke-width="3" stroke="#ff690b"/><circle cx="25" cy="19" r="2"/>',
'<g transform="translate(6 4) scale(.84)">'+tire+'</g><path stroke="#ec630d" stroke-width="3" d="M6 20Q9 1 34 4l-6-3m6 3-5 5M54 26Q52 45 27 44l6-5m-6 5 6 2"/>'
][i])+'</svg>'}
