html = open('rebien.html', encoding='utf-8').read()

pos = html.find('function updateGameplay(')
print(html[pos:pos+2000])
