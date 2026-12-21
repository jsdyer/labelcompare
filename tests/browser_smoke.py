"""Exercise real retained labels and arbitrary barcode lookup at a project subpath."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json, os
from pathlib import Path
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass


def main():
    screenshots=ROOT/'browser-checks';screenshots.mkdir(exist_ok=True)
    saved=json.loads((ROOT/'web/data/examples.json').read_text())
    config=json.loads((ROOT/'web/config.json').read_text())
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT/'dist',Path(temporary)/'labelcompare')
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(QuietHandler,directory=temporary))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'));page=browser.new_page(viewport={'width':1280,'height':1000})
                errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                page.route('**/assets/tool-metrics.js',lambda route:route.fulfill(status=200,body=''))
                page.goto(f'http://127.0.0.1:{server.server_port}/labelcompare/')
                page.locator('#status').filter(has_text='saved labels loaded').wait_for()
                page.route('**/api/status',lambda route:route.fulfill(json={'configured':{}},headers={'Access-Control-Allow-Origin':'*'}))
                page.locator('#second-source summary').click()
                page.locator('#check-availability').filter(has_text='unavailable').wait_for()
                page.locator('#check-example').click()
                assert page.locator('#check-second').is_hidden()
                assert page.locator('#sample-page').is_visible()
                page.locator('#second-source summary').click()
                page.unroute('**/api/status')
                checks=[]
                def gateway(route):
                    headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
                    if route.request.method=='OPTIONS':
                        route.fulfill(status=204,headers=headers)
                        return
                    if route.request.url.endswith('/status'):
                        route.fulfill(json={"configured":{"labelcompare":True}},headers=headers)
                        return
                    checks.append(route.request.post_data_json)
                    route.fulfill(json={'fetched_at':'2026-12-17T12:00:00Z','data':{
                        'barcode':'8000500227848','title':'Secondary test record','flagged':['Milk'],
                        'qualified':['dairy'],'evidence':[{'ingredient':'<img onerror=fail>','flags':['Milk'],'source':'Test package'}],
                        'provenance':[{'key':'backfillNutrientsProcessed','value':False}], 'traces':'Mock trace statement'
                    }},headers=headers)
                page.route('https://coolcode-visitor-api.jeffdyer.workers.dev/api/**',gateway)
                page.locator('#second-source summary').click()
                page.locator('#check-example').click()
                page.locator('#check-second').wait_for()
                assert not checks and 'NutriGraphAPI' in page.locator('#sample-page').inner_text()
                page.locator('#check-code').fill('8000500227849')
                assert page.locator('#check-second').is_disabled() and not checks
                page.locator('#check-example').click()
                page.locator('#check-second').click()
                page.locator('#second-result').filter(has_text='Secondary test record').wait_for()
                assert checks==[{'barcode':'8000500227848'}]
                assert page.locator('#second-result img').count()==0
                assert 'Mock trace statement' in page.locator('#second-result').inner_text()
                assert 'backfillNutrientsProcessed · false' in page.locator('#second-result').inner_text()
                assert 'Additional AI analysis · dairy' in page.locator('#second-result').inner_text()
                assert page.evaluate("!JSON.stringify(localStorage).includes('Mock trace statement')")
                if config['initialBarcodes']:
                    for target in ('#export-json','#export-csv'):
                        with page.expect_download() as captured:
                            page.locator(target).click()
                        assert 'Secondary test record' not in captured.value.path().read_text()
                page.set_viewport_size({'width':320,'height':800})
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                page.locator('#second-source summary').click()
                page.wait_for_function("document.getElementById('second-result').textContent===''")
                page.set_viewport_size({'width':1280,'height':1000})
                expected=len(config['initialBarcodes'])
                assert page.locator('.product-card').count()==expected
                assert f'{expected} of {config["maxProducts"]}' in page.locator('#capacity').inner_text()
                assert page.locator('#nutrition-head a').count()==expected
                assert page.locator('#focus-list button').count()==expected
                if expected>=2:
                    page.locator('#focus-list button').nth(1).click()
                    assert page.locator('#focus-list button').nth(1).get_attribute('aria-pressed')=='true'
                    page.locator('#focus-nutrient').select_option('sugars')
                    assert page.locator('#focus-list button').nth(1).get_attribute('aria-pressed')=='true'
                assert page.locator('#nutrition-head a').first.get_attribute('href').startswith('https://world.openfoodfacts.org/product/')
                assert page.locator('#bar-note').is_visible()==(page.locator('.amount-track').count()>0)
                page.set_viewport_size({'width':320,'height':800})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.set_viewport_size({'width':1280,'height':1000})
                if expected:
                    page.locator('#label-summary summary').click()
                    assert page.locator('#label-head a').count()==expected
                    assert page.locator('#label-body td').count()==3*expected
                    assert all(v.strip() for v in page.locator('#label-body td').all_text_contents())
                    page.set_viewport_size({'width':320,'height':800})
                    assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                    page.set_viewport_size({'width':1280,'height':1000})
                    page.locator('.label-details summary').first.click()
                page.locator('#basis').select_option('serving')
                if expected:
                    assert page.locator('.label-details').first.evaluate('(node)=>node.open')
                assert not page.locator('#focus-list .difference').count()
                assert not page.locator('#bar-note').is_visible() and not page.locator('.amount-track').count()
                if expected: assert 'serving' in page.locator('#basis-note').inner_text().lower()
                page.locator('#basis').select_option('per100')
                if saved['records']:
                    page.locator('#clear').click()
                    assert page.locator('.product-card').count()==0
                    assert page.locator('#label-summary').is_hidden()
                    response=json.loads((ROOT/'tests/fixtures/milk.json').read_text())['raw']
                    page.route('https://world.openfoodfacts.org/api/v3/product/**',lambda route:route.fulfill(status=200,content_type='application/json',body=json.dumps(response),headers={'Access-Control-Allow-Origin':'*'}))
                    page.locator('#barcode').fill('68700104060')
                    page.locator('#add-product').click()
                    page.locator('#status').filter(has_text='Source records can differ').wait_for()
                    assert page.locator('.product-card').count()==1
                    assert page.locator('.product-card .origin').inner_text().strip().casefold()=='live lookup'
                    assert page.locator('.product-card').get_attribute('data-barcode')==response['product']['code']
                    page.locator('#basis').select_option('serving')
                    assert page.locator('#nutrition-body tr').filter(has_text='Calcium (mg)').locator('td').inner_text()=='500'
                    assert page.locator('#nutrition-body tr').filter(has_text='Vitamin D (µg)').locator('td').inner_text()=='5'
                    page.locator('.label-details summary').click()
                    assert page.locator('.photo-links a').count()==3
                    assert 'Not reported' in page.locator('.label-details').inner_text()
                    with page.expect_download() as download:
                        page.locator('#export-json').click()
                    receipt=json.loads(Path(download.value.path()).read_text())
                    assert receipt['records'][0]['raw']['product']['code']==response['product']['code']
                    receipt['records'][0]['raw']['product']['product_name_en']='<img src=x onerror="alert(1)">'
                    page.locator('#import-json').set_input_files({'name':'receipt.json','mimeType':'application/json','buffer':json.dumps(receipt).encode()})
                    page.locator('#status').filter(has_text='opened locally').wait_for()
                    assert '<img src=x' in page.locator('.product-card h3').inner_text()
                    assert page.locator('img[src="x"]').count()==0
                    page.locator('#clear').click()
                    # Restore configured labels for meaningful screenshots.
                    for code in config['initialBarcodes']:
                        page.locator(f'[data-example="{code}"]').click()
                page.locator('#rh-family').fill('Actual oats')
                page.locator('#rh-date').fill('2026-01-01')
                page.locator('#rh-store').fill('Store')
                page.locator('#rh-quantity').fill('1000')
                page.locator('#rh-paid').fill('4.00')
                page.locator('#rh-confirmed').check()
                page.locator('#rh-form button[type="submit"]').click()
                assert '1 recorded purchases' in page.locator('#rh-count').inner_text()
                page.locator('#rh-date').fill('2026-02-01')
                page.locator('#rh-quantity').fill('800')
                page.locator('#rh-confirmed').check()
                page.locator('#rh-form button[type="submit"]').click()
                assert '+25%' in page.locator('#rh-changes').inner_text()
                page.locator('#rh-save').click()
                page.locator('#rh-clear').click()
                page.locator('#rh-load').click()
                assert '2 recorded purchases' in page.locator('#rh-count').inner_text()
                own='coolcode:labelcompare:receipt-history:v1'
                old='coolcode:undefined:receipt-history:v1'
                saved=page.evaluate('key=>localStorage.getItem(key)',own)
                assert saved and page.evaluate('key=>localStorage.getItem(key)',old) is None
                page.evaluate('([key,value])=>localStorage.setItem(key,value)',[old,saved])
                page.locator('#rh-recover').evaluate('el=>el.click()')
                assert '2 recorded purchases' in page.locator('#rh-count').inner_text()
                page.locator('#rh-forget').click()
                assert page.evaluate('key=>localStorage.getItem(key)',own) is None
                assert page.evaluate('key=>localStorage.getItem(key)',old)==saved
                page.screenshot(path=str(screenshots/'desktop.png'),full_page=True)
                page.set_viewport_size({'width':390,'height':844})
                assert page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
                page.screenshot(path=str(screenshots/'mobile.png'),full_page=True)
                assert not errors,errors
                browser.close()
            print('Browser checks passed: expandable defaults, barcode lookup, serving basis, receipt download/import, safe source text, mobile layout')
        finally:server.shutdown()

if __name__=='__main__':main()
