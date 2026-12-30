const I={odo:'M3 18a10 10 0 1 1 18 0H3M12 15l4-6M6 12h.3M12 6v.5M18 12h.3',calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 15h2',down:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',star:'M12 2l3.2 6.4 6.8 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 6.8-1Z',whats:'M4 17a9.8 9.8 0 1 1 3.5 3.4L2 22Z M8 7q-3 3 2 7t7 1l-3-1.7-1.1 1q-2.8-1.4-3.8-4l1-1L9 7Z',waze:'M2 15q3 0 3-5a8 8 0 1 1 8 8Q5 19 2 15Z M10 9h.1M16 9h.1M10 12q3 4 6 0M9 19a1.6 1.6 0 1 1-3 0 1.6 1.6 0 1 1 3 0M18 19a1.6 1.6 0 1 1-3 0 1.6 1.6 0 1 1 3 0'}
const soc={fb:'<circle cx="12" cy="12" r="12" fill="#176cf0"/><path fill="white" d="M10 24V14H7v-4h3V8c0-4 2-5 5-5h3v4h-2c-1 0-2 0-2 2v1h4l-1 4h-3v10Z"/>',google:'<path fill="#4285f4" d="M23 12l-.2-2H12v4.4h6.2q-.4 2-2.4 3.4l3.7 2.9Q23 17.4 23 12"/> <path fill="#34a853" d="M19.5 20.7A11.7 11.7 0 0 1 1.6 17l3.8-2.9q3 6.9 10.4 3.7Z"/><path fill="#fbbc05" d="M1.6 17a12 12 0 0 1 0-10l3.8 2.9a7 7 0 0 0 0 4.2Z"/><path fill="#ea4335" d="M1.6 7Q8-4 20.1 3.4L17 6.6Q9 2.1 5.4 9.9Z"/>',maps:'<path fill="#34a853" d="M12 24c-1-5-9-9-9-15a9 9 0 1 1 18 0c0 6-8 10-9 15Z"/><path fill="#4285f4" d="M3 9q0-5 4-7l6 6-7 8Q3 12 3 9"/><path fill="#ea4335" d="M6 2q6-4 12 0l-6 7Z"/><path fill="#fbbc05" d="M6 16L18 2l2 3L8 19Z"/><circle cx="12" cy="9" r="3.5" fill="white"/>'}
Object.assign(I,{
  pieza:'M12 2 3 7v10l9 5 9-5V7L12 2ZM3 7l9 5 9-5M12 12v10M7 5l9 5',
  nota:'M8 17Q8 15 6 13a8 8 0 1 1 12 0Q16 15 16 17ZM9 21h6',
  check:'M5 12l4 4L19 6'
});
export function icono(id) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" class="'+(I[id]?'i':'soc')+'">'+(I[id]?'<path d="'+I[id]+'"/>':soc[id])+'</svg>';
}
