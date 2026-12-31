"""Black box subpath tests. Use --live after deployment, with the same staged files."""
import argparse
import xml.etree.ElementTree as ET
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import shutil
import subprocess
import threading
from urllib.parse import urljoin
from urllib.request import urlopen
from playwright.sync_api import sync_playwright
from release import ROOT, WEB


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextmanager
def serve(path, live):
    if live:
        yield 'https://loaff123.github.io/rowsight/'
        return
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory=path)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/rowsight/'
        finally:
            server.shutdown()


def run(browser, base, width, height, folder, axe):
    page = browser.new_page(viewport=dict(width=width, height=height), has_touch=width<=390)
    page.set_default_timeout(8000)
    errors, hits, scans = [], set(), []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type in ('warning','error') else None)
    page.on('requestfailed', lambda r: errors.append((r.url,r.failure)))
    page.on('response',lambda r:hits.add(r.url) if r.ok or r.status==304 else errors.append(r.status))
    loc=page.locator

    def layout():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    def audit(stage):
        if not axe:
            return
        if not page.evaluate("typeof axe === 'object'"):
            page.add_script_tag(path=axe)
        result=page.evaluate("""async () => {
          const a=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})
          return {pass:a.passes.length, review:a.incomplete.flatMap(v=>v.nodes.map(n=>[v.id,n.target[0],n.failureSummary])),
            violations:a.violations.map(v=>[v.id,v.nodes.slice(0,2).map(n=>[n.target,n.failureSummary])])}
        }""")
        review=result.pop('review')
        for rule,target,reason in review:
            assert rule=='color-contrast',(stage,target,reason)
            if loc(target).first.evaluate('e=>e.tagName==="text"'):
                # Text occupies the reserved strips of a solid navy plot.
                assert loc(target).evaluate_all("""nodes=>nodes.length>0 && nodes.every(e=>{
                   const box=e.getBBox(),svg=e.closest('svg')
                   return ['rgb(125, 202, 255)','rgb(220, 227, 245)'].includes(getComputedStyle(e).fill) &&
                    getComputedStyle(svg.firstElementChild).fill==='rgb(24, 30, 50)' &&
                    (box.y+box.height<40||box.y>svg.viewBox.baseVal.height-37)
                })"""),target
                continue
            assert loc(target).first.evaluate("e=>['TD','TH'].includes(e.tagName)") or target in ['#sample','#raw','#editTitle','#error','#use','#cancel','#schema','#levels','#target','#desired','#viewer','#slider','label[for="raw"]'],(stage,target,reason)
            # Test text contrast against the opaque background directly.
            assert loc(target).evaluate("""e=>{
              const luminance=s=>{
                const v=s.match(/[0-9]+/g).map(Number).map(n=>n/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
                return .2126*v[0]+.7152*v[1]+.0722*v[2]
              }
              e.scrollIntoView({block:'center',inline:'center'})
              const r=e.getBoundingClientRect(),style=getComputedStyle(e)
              const bg=style.backgroundColor==='rgba(0, 0, 0, 0)'?getComputedStyle(e.parentElement).backgroundColor:style.backgroundColor
              const a=luminance(style.color), b=luminance(bg)
              return bg.startsWith('rgb(') && (Math.max(a,b)+.05)/(Math.min(a,b)+.05)>=4.5 &&
                [.2,.5,.8].every(i=>[.3,.7].every(j=>document.elementFromPoint(r.left+i*r.width,r.top+j*r.height)===e))
            }"""),target
        result['contrastChecks']=len(review)
        assert not result['violations'],(width,stage,result)
        scans.append([stage,result])

    def save(sel):
        with page.expect_download() as info:
            loc(sel).click()
        return info.value.path().read_bytes()

    def shots(suffix):
        page.evaluate("window.scrollTo(0,0)")
        page.mouse.move(0,0)
        layout()
        page.screenshot(path=folder/f'{width}{suffix}.jpg',full_page=True,quality=82)

    page.goto(base,wait_until='networkidle')
    assert {base,*[base+f for f in WEB if f.endswith(('.mjs','.css'))]}<=hits,hits
    def stats():
        return loc('#stats b').all_text_contents()
    def run_cli(*opts):
        return subprocess.check_output(['node','cli.mjs','demo',*opts],cwd=ROOT)
    original=['+2.5 mm','3','1750 mm']
    assert stats()==original and loc('html').get_attribute('lang')=='en',stats()
    assert '984' in loc('#requirement').inner_text()
    shots('')
    audit('default')
    assert save('#csv')==run_cli('--csv')
    assert save('#results')==run_cli()
    assert json.loads(save('#input'))==json.loads((ROOT/'example.json').read_text())
    drawing=ET.fromstring(save('#svg'))
    assert drawing.tag.endswith('svg') and len(drawing)>50
    loc('#viewer').select_option('9')
    assert '300/41' in loc('#detail').inner_text()
    loc('#worst').press('Enter')
    assert loc('#viewer').input_value()=='2'
    loc('#high').press('Space')
    assert stats()[-1]=='1800 mm'
    assert save('#csv')==run_cli('--high')
    loc('#levels').fill('0,400')
    loc('#verify').click()
    assert 'Check' in loc('#issue').inner_text()
    loc('#levels').fill(','.join(str(i*200) for i in range(10)))
    loc('#levels').press('Enter')
    assert stats()[0]=='-50 mm'
    loc('#lang').click()
    assert stats()[0]=='-50 mm'
    loc('#low').click()
    loc('#aligned').click()
    assert stats()[0]=='-75 mm' and '1717' in loc('#requirement').inner_text()
    shots('-zh')
    audit('aligned')
    loc('#staggered').click()
    loc('#apply').click()
    assert loc('#target').input_value()=='984'
    assert float(stats()[0].split()[0])>=25
    loc('#slider').press('Home')
    assert loc('#target').input_value()=='0'
    loc('#target').fill('900')
    assert stats()==original
    loc('#sample').select_option('1')
    assert stats()[0]=='0 mm'
    loc('#sample').select_option('2')
    assert loc('tbody tr').count()==6
    loc('#edit').click()
    current=json.loads(loc('#raw').input_value())
    for bad in ['{}','[','{"grid":7,"grid":8}',json.dumps(current).replace('1200','1200.000000000000001',1)]:
        loc('#raw').fill(bad)
        loc('#use').click()
        assert loc('#error').inner_text()
    current['rows'][1][3:5]=[111,115]
    loc('#raw').fill(json.dumps(current))
    loc('#use').click()
    assert '冲突' in loc('#error').inner_text()
    audit('editor')
    loc('#raw').press('Escape')
    assert not loc('dialog').is_visible()
    loc('#edit').click()
    custom=dict(layout='aligned',target=1700,grid=5,rails=[],
                rows=[[4000+i*900,1100,1260,i*200,i*200,0,250 if i else 0] for i in range(80)])
    loc('#raw').fill(json.dumps(custom))
    loc('#use').click()
    assert loc('#sample').input_value()=='3'
    assert loc('tbody tr').count()==80
    layout()
    loc('#sample').select_option('0')
    loc('#sample').select_option('3')
    assert json.loads(save('#input'))==custom
    page.reload(wait_until='networkidle')
    assert stats()==original and loc('html').get_attribute('lang')=='en'
    assert not errors and all(s.startswith(base) for s in hits),(errors,hits)
    print(json.dumps(dict(width=width,height=height,scans=scans,errors=errors,
                          resources=sorted(s[len(base):] for s in hits))),flush=True)
    page.close()
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--live',action='store_true')
    parser.add_argument('--axe',type=Path)
    args=parser.parse_args()
    args.output.mkdir(exist_ok=True,parents=True)
    target=args.output/'stage'/'rowsight'
    target.mkdir(exist_ok=True,parents=True)
    for f in WEB:
        shutil.copyfile(ROOT/f,target/f)
    assert sorted(p.name for p in target.iterdir())==sorted(WEB)
    with serve(target.parent,args.live) as base,sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=shutil.which('chromium'))
        print('Chromium',b.version,'live' if args.live else 'staged')
        for f in WEB:
            if f=='.nojekyll':
                continue
            with urlopen(urljoin(base, '' if f=='index.html' else f),timeout=20) as r:
                assert r.status==200 and r.read()==(ROOT/f).read_bytes(),(f,r.status)
        for w,h in [(1366,900),(390,844),(320,740),(768,1024)]:
            run(b,base,w,h,args.output,args.axe)
        b.close()
