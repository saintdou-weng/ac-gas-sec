/* VRT 信件讀取（2026-11-29）：Outlook .msg／.eml → 主旨、寄件人、附件。
   從 vrt-smart-import-v1.js 抽出的純讀檔部分，給沒有智慧匯入的平台（SEC、GASCheck、GA-EXP）匯入照片用；不加任何畫面。 */
(function(g){'use strict';if(g.VRTMailParse)return;
  const rd32=(b,o)=>(b[o]|(b[o+1]<<8)|(b[o+2]<<16)|(b[o+3]<<24))>>>0;
  function parseMsg(XLSX,u8){const c=XLSX.CFB.read(u8,{type:'array'});const get=p=>{const e=XLSX.CFB.find(c,p);return e&&e.content&&e.content.length?new Uint8Array(e.content):null};
    const out={subject:u16(get('/__substg1.0_0037001F')),from:u16(get('/__substg1.0_0C1A001F'))||u16(get('/__substg1.0_0042001F')),date:'',attachments:[]};
    const props=get('/__properties_version1.0');if(props)for(let o=32;o+16<=props.length;o+=16){const tag=rd32(props,o);if(tag===0x00390040||tag===0x0E060040){const ft=rd32(props,o+12)*4294967296+rd32(props,o+8);const d=new Date(ft/1e4-11644473600000);if(!isNaN(d)&&(!out.date||tag===0x00390040))out.date=d.toISOString()}}
    const dirs=[...new Set(c.FullPaths.map(p=>{const m=p.match(/^(?:Root Entry\/)?(__attach_version1\.0_#[0-9A-Fa-f]{8})\//);return m?m[1]:''}).filter(Boolean))].sort();
    dirs.forEach(dn=>{const r='/'+dn+'/';const name=u16(get(r+'__substg1.0_3707001F'))||u16(get(r+'__substg1.0_3704001F'))||u16(get(r+'__substg1.0_3001001F'));const data=get(r+'__substg1.0_37010102');
      const mime=u16(get(r+'__substg1.0_370E001F')),cid=u16(get(r+'__substg1.0_3712001F'));if(!data||!name)return;   // embedded messages (method 5) carry no 37010102 → not offered
      const inline=!!cid&&/^image\//i.test(mime||'')&&/^image\d{3}\./i.test(name);out.attachments.push({name,data,mime,inline})});
    return out}
  /* ── .eml (MIME) → subject, from, date, attachments ── */
  const latin1=u8=>{let s='';for(let i=0;i<u8.length;i+=8192)s+=String.fromCharCode.apply(null,u8.subarray(i,i+8192));return s};
  const utf8=u8=>{try{return new TextDecoder('utf-8').decode(u8)}catch(_){return latin1(u8)}};
  const b64bytes=s=>{const bin=(typeof atob==='function'?atob:(x=>Buffer.from(x,'base64').toString('latin1')))(String(s).replace(/[^A-Za-z0-9+/=]/g,''));const u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u};
  const qpbytes=s=>{s=String(s).replace(/=\r?\n/g,'');const out=[];for(let i=0;i<s.length;i++){if(s[i]==='='&&/^[0-9A-F]{2}$/i.test(s.substr(i+1,2))){out.push(parseInt(s.substr(i+1,2),16));i+=2}else out.push(s.charCodeAt(i)&255)}return new Uint8Array(out)};
  function decodeWords(v){return String(v||'').replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=\s*/g,(m,cs,enc,txt)=>{const by=/b/i.test(enc)?b64bytes(txt):qpbytes(txt.replace(/_/g,' '));try{return new TextDecoder(cs).decode(by)}catch(_){return latin1(by)}})}
  function headers(block){const H={};String(block).replace(/\r?\n[ \t]+/g,' ').split(/\r?\n/).forEach(l=>{const i=l.indexOf(':');if(i>0){const k=l.slice(0,i).trim().toLowerCase();if(!(k in H))H[k]=l.slice(i+1).trim()}});return H}
  const param=(h,p)=>{const m=String(h||'').match(new RegExp(p+'\\*=([^;]+)','i'));if(m){const v=m[1].trim().replace(/^"|"$/g,'');const mm=v.match(/^([^']*)'[^']*'(.*)$/);if(mm){try{return decodeURIComponent(mm[2])}catch(_){return mm[2]}}return v}
    const m2=String(h||'').match(new RegExp(p+'="([^"]*)"','i'))||String(h||'').match(new RegExp(p+'=([^;\\s]+)','i'));return m2?decodeWords(m2[1]):''};
  function parseEml(u8){const raw=latin1(u8);const out={subject:'',from:'',date:'',attachments:[]};
    const walk=(part,depth)=>{const i=part.search(/\r?\n\r?\n/);const H=headers(i<0?part:part.slice(0,i));const body=i<0?'':part.slice(i).replace(/^\r?\n\r?\n/,'');if(depth===0){out.subject=decodeWords(H.subject||'');out.from=decodeWords(H.from||'');const d=Date.parse(H.date||'');if(!isNaN(d))out.date=new Date(d).toISOString()}
      const ct=H['content-type']||'text/plain';const bd=param(ct,'boundary');
      if(/^multipart\//i.test(ct)&&bd&&depth<6){body.split('--'+bd).slice(1).forEach(p=>{if(/^--/.test(p))return;walk(p.replace(/^\r?\n/,'').replace(/\r?\n$/,''),depth+1)});return}
      const cd=H['content-disposition']||'';const name=param(cd,'filename')||param(ct,'name');if(!name)return;
      const enc=(H['content-transfer-encoding']||'').toLowerCase();const data=enc==='base64'?b64bytes(body):enc==='quoted-printable'?qpbytes(body):Uint8Array.from(body,c=>c.charCodeAt(0)&255);
      const inline=/^inline/i.test(cd)&&!!H['content-id']&&/^image\//i.test(ct);out.attachments.push({name,data,mime:ct.split(';')[0].trim(),inline})};
    walk(raw,0);return out}
  /* ── zip → entries (folders, __MACOSX, desktop junk dropped) ── */
  /* zip names arrive as the raw bytes; UTF-8 names (Windows / macOS zips with Chinese or Khmer names) are decoded, others kept as they are */
  const zipName=s=>{if(!/[\u0080-\u00ff]/.test(s)||/[^\u0000-\u00ff]/.test(s))return s;try{return new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(s,ch=>ch.charCodeAt(0)))}catch(_){return s}};
  g.VRTMailParse={version:'1.0.0',parseMsg,parseEml};
})(typeof window!=='undefined'?window:globalThis);
