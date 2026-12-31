import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc, collection, getDocs, limit, query, where } from 'firebase/firestore';
import { useState } from 'react';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, confirm, Field, Row, Screen } from '@/components/ui';
import { db } from '@/config/firebase';
import { useLibrary } from '@/context/library-context';
import { useToast } from '@/context/toast-context';
import type { Category } from '@/lib/types';

export default function Categories() {
  const { categories } = useLibrary();
  const toast = useToast();
  const [name, setName] = useState('');
  const add = async () => {
    try {
      const id = name.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
      if (!/^[\w-]+$/.test(id)) throw new Error('Use English letters and numbers.');
      const ref = doc(db, 'categories', id);
      if ((await getDoc(ref)).exists()) throw new Error('This category already exists.');
      await setDoc(ref, { name: name.trim(), active: true, createdAt: serverTimestamp() });
      setName('');
    } catch (e) { toast.fail(e); }
  };
  const remove = async (c: Category) => {
    try {
      const used = await getDocs(query(collection(db, 'books'), where('categoryId', '==', c.id), limit(1)));
      if (!used.empty) throw new Error('Books use this category. Turn it off instead.');
      if (await confirm('Delete category?', c.name, 'Delete')) await deleteDoc(doc(db, 'categories', c.id));
    } catch (e) { toast.fail(e); }
  };
  return (
    <Screen width={680}>
      <Field label="New category" value={name} onChangeText={setName} maxLength={40} onSubmitEditing={add} />
      <Button title="Add category" onPress={add} disabled={name.trim().length < 2} style={{ marginBottom: 20 }} />
      {categories.map((c) => (
        <Card key={c.id} style={{ marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ThemedText style={{ flex: 1, opacity: c.active ? 1 : 0.5 }}>{c.name}{c.active ? '' : ' (off)'}</ThemedText>
          <Row><Button kind="secondary" title={c.active ? 'Turn off' : 'Turn on'} onPress={() => { updateDoc(doc(db, 'categories', c.id), { active: !c.active }).catch(toast.fail); }} /><Button kind="danger" title="Delete" onPress={() => remove(c)} /></Row>
        </Card>
      ))}
    </Screen>
  );
}
